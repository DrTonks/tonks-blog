const base=(import.meta.env.PUBLIC_SLEEPY_API_BASE || '/api').replace(/\/$/,'');
const cache=new Map<string,{count:number;at:number}>();
const articles = `${base}/blog/community/articles`;
const batchLimit = 32;
const cacheDuration = 60_000;
let useLegacyUntil = 0;
const validCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
let stopCards: (()=>void)|undefined;
let installed=false;

// Install from the persistent layout. Astro can emit a card's deduplicated
// script inside the inert post-pool template, where it will never execute.
export function installArticleCounts(){
  if(installed)return;
  installed=true;
  initializeArticleCounts();
  document.addEventListener('tonks:post-list-updated',initializeArticleCounts);
  // @swup/astro also emits astro:page-load from page:view. Subscribe only
  // once so one navigation does not abort and recreate the same observers.
  const hook=()=>window.swup?.hooks.on('page:view',initializeArticleCounts);
  if(window.swup)hook();else document.addEventListener('swup:enable',hook,{once:true});
}

export function initializeArticleCounts(){
  stopCards?.();stopCards=observeArticleCounts(document,'.post-card');
}

// Each island owns its observer/requests; filtering the archive must not stop home cards.
export function observeArticleCounts(root:ParentNode, parentSelector='.archive-entry'){
  const controller=new AbortController();const {signal}=controller;
  const queue:HTMLElement[]=[];
  const fallback:HTMLElement[]=[];
  let active=0;
  const show=(host:HTMLElement,count:number)=>{
    if(signal.aborted || !host.isConnected)return;
    host.hidden=count===0;host.querySelector('span')!.textContent=String(count);
    host.setAttribute('aria-label',`查看文章 ${count} 条评论`);
    host.title=`${count} 条评论`;
    if(count>0)host.closest('.archive-entry')?.setAttribute('aria-description',`${count} 条评论`);
  };
  function publish(host:HTMLElement, count:number) {
    if(signal.aborted)return;
    cache.set(host.dataset.articleCount!,{count,at:Date.now()});
    show(host,count);
  }
  async function loadOne(host:HTMLElement) {
    const id=host.dataset.articleCount!;
    try {
      const response=await fetch(`${articles}/${encodeURIComponent(id)}/comments`,{signal});
      if(!response.ok)return;
      const data=await response.json();
      if(data.success && validCount(data.count))publish(host,data.count);
    } catch { /* Leave unavailable counters hidden. */ }
  }
  async function loadBatch(hosts:HTMLElement[]) {
    const articleIds=[...new Set(hosts.map(host=>host.dataset.articleCount!))];
    try {
      const response=await fetch(`${articles}/comment-counts`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({articleIds}),signal,
      });
      if(!response.ok) {
        // Only fall back when the route is unsupported. A transient outage
        // or rate limit must never turn one request into 32 heavier queries.
        if(!signal.aborted && [404,405,501].includes(response.status)) {
          useLegacyUntil=Date.now()+cacheDuration;
          fallback.push(...hosts);
        }
        return;
      }
      const {counts}=await response.json();
      if(!counts || typeof counts!=='object' || Array.isArray(counts))return;
      if(signal.aborted)return;
      for(const host of hosts) {
        const count=counts[host.dataset.articleCount!];
        // Unpublished/protected articles are intentionally omitted. Never
        // probe their comment endpoints or cache a made-up zero.
        if(validCount(count))publish(host,count);
        else {
          host.hidden=true;
          host.closest('.archive-entry')?.removeAttribute('aria-description');
        }
      }
    } catch { /* Leave counters uncached so the next visit can retry. */ }
  }
  function work(){
    while(!signal.aborted && active<2 && (queue.length || fallback.length)){
      const single=fallback.shift() ?? (Date.now()<useLegacyUntil ? queue.shift() : undefined);
      active++;
      const request=single ? loadOne(single) : loadBatch(queue.splice(0,batchLimit));
      void request.finally(()=>{active--;work();});
    }
  }
  // Hidden counters have no geometry; observe their visible card instead.
  const counters=root.querySelectorAll<HTMLElement>('[data-article-count]');
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      observer.unobserve(entry.target);
      const host=entry.target.querySelector<HTMLElement>('[data-article-count]');
      if(!host)continue;
      const cached=cache.get(host.dataset.articleCount!);
      if(cached && Date.now()-cached.at<cacheDuration)show(host,cached.count);
      else queue.push(host);
    }
    work();
  },{rootMargin:'200px'});
  counters.forEach(host=>{const card=host.closest(parentSelector);if(card)observer.observe(card);});
  return ()=>{observer.disconnect();controller.abort();queue.length=0;fallback.length=0;};
}
