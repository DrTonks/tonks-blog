import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {reusePagePreloads} from '../src/utils/page-preloads.ts';
import {AWAY_PAGE_TITLE, installVisibilityTitle} from '../src/utils/visibility-title.ts';

test('hidden tab restores the latest Swup title only once, even on pagehide', t=>{
  const doc=Object.assign(new EventTarget(),{title:'首页',hidden:false});
  let expire, changed;
  const win=Object.assign(new EventTarget(),{
    setTimeout(fn,ms){assert.equal(ms,12000);expire=fn;return 1;},
    clearTimeout(){expire=undefined;},
  });
  class Observer {
    constructor(fn){changed=fn;}
    observe(){}
    disconnect(){}
  }
  Object.assign(globalThis,{window:win,document:doc,MutationObserver:Observer});
  t.after(()=>{
    win.__tonksVisibilityTitleCleanup?.();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.MutationObserver;
  });
  installVisibilityTitle();
  const visibility=hidden=>{
    doc.hidden=hidden;
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  visibility(true);
  assert.equal(doc.title,AWAY_PAGE_TITLE);
  doc.title='归档';changed();
  expire();changed();
  assert.equal(doc.title,'归档');
  assert.equal(expire,undefined);
  visibility(false);
  visibility(true);
  assert.equal(doc.title,AWAY_PAGE_TITLE);
  win.dispatchEvent(new Event('pagehide'));
  assert.equal(doc.title,'归档');
  assert.equal(expire,undefined);
});

function setupSwup(){
  const hooks={};
  reusePagePreloads({findPlugin:()=>true,hooks:{replace:(name,fn)=>{hooks[name]=fn;}}});
  return {
    start:(url,makeRequest)=>hooks['page:preload']({},{url},makeRequest),
    load:(url,next,options={},read=true)=>hooks['page:load']({to:{url},cache:{read}},{options},next),
    pageLoad:hooks['page:load'],
  };
}

test('a click reuses the pending page, preserving incoming CSS warming and pagination size',async()=>{
  const {start,load,pageLoad}=setupSwup();
  const url='/2/?size=8';
  const pending=Promise.withResolvers();
  const preload=start(url,()=>pending.promise);
  const unrelated=()=>Promise.resolve('normal');
  assert.equal(await load('/2/?size=12',unrelated),'normal');
  assert.equal(await load(url,unrelated,{method:'POST'}),'normal');
  assert.equal(await load(url,unrelated,{},false),'normal');
  const args={options:{}};
  const click=pageLoad({to:{url},cache:{read:true}},args,assert.fail);
  const page={url,html:'<p>Page</p>'};
  pending.resolve(page);
  assert.equal(await preload,page);
  assert.equal(await click,page);
  assert.equal(args.page,page);
  assert.equal(args.cache,false);
  assert.equal(await load(url,unrelated),'normal');
});

test('failed speculation retries via the regular navigation path and releases its key',async()=>{
  const {start,load}=setupSwup();
  const url='/2/';
  const preload=start(url,()=>Promise.reject(new Error('first try')));
  const click=load(url,()=>Promise.resolve('fresh'));
  await assert.rejects(preload,/first try/);
  assert.equal(await click,'fresh');
  assert.equal(await start(url,()=>Promise.resolve('next')),'next');
});

const source=readFileSync(new URL('../src/utils/article-counts.ts',import.meta.url),'utf8')
  .replace('import.meta.env.PUBLIC_SLEEPY_API_BASE','undefined');
const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const settle=()=>new Promise(resolve=>setImmediate(resolve));

function counters(serve){
  const requests=[];
  let intersect;
  const context={
    exports:{}, AbortController,
    IntersectionObserver:class {
      constructor(callback,options){intersect=callback;assert.equal(options.rootMargin,'200px');}
      observe(){} unobserve(){} disconnect(){}
    },
    fetch:async(url,{body,signal})=>{
      const ids=body?JSON.parse(body).articleIds:undefined;
      requests.push({url,ids,signal});
      const data=await serve(ids);
      if(typeof data==='number')return {ok:false,status:data};
      return {ok:true,status:200,json:()=>data};
    },
  };
  vm.runInNewContext(code,context);
  function show(...ids){
    const hosts=ids.map(id=>({
      dataset:{articleCount:id},isConnected:true,hidden:true,span:{},
      closest(){return this;},querySelector(){return this.span;},setAttribute(){},removeAttribute(){},
    }));
    const stop=context.exports.observeArticleCounts({querySelectorAll:()=>hosts});
    intersect(hosts.map(host=>({isIntersecting:true,target:{querySelector:()=>host}})));
    return {hosts,stop};
  }
  return {requests,show};
}

test('each visible batch includes at most 32 unique IDs, zero stays hidden and counts are cached',async()=>{
  const {requests,show}=counters(ids=>({counts:Object.fromEntries(ids.map(id=>[id,Number(id)]))}));
  const {hosts}=show(...Array.from({length:40},(_,i)=>String(i)));
  await settle();
  assert.deepEqual(requests.map(r=>r.ids.length),[32,8]);
  assert.equal(hosts[0].hidden,true);
  assert.equal(hosts[39].hidden,false);
  assert.equal(hosts[39].span.textContent,'39');
  const again=show('0','39');
  assert.equal(again.hosts[1].span.textContent,'39');
  assert.equal(requests.length,2);
});

test('omitted or invalid counts remain hidden without probing individual articles',async()=>{
  const {requests,show}=counters(()=>({counts:{a:3,b:-1}}));
  const {hosts}=show('a','b','c/d');
  await settle();
  assert.deepEqual(requests.map(r=>r.url),['/api/blog/community/articles/comment-counts']);
  assert.deepEqual(hosts.map(h=>h.hidden),[false,true,true]);
  assert.equal(hosts[0].span.textContent,'3');
});

test('old API temporarily bypasses further attempts and cancelled observers publish nothing',async()=>{
  const {requests,show}=counters(ids=>ids?404:{success:true,count:5});
  show('a','b/c');
  await settle();
  show('c');
  await settle();
  assert.equal(requests.filter(r=>r.ids).length,1);
  assert.equal(requests.length,4);
  assert.equal(requests[2].url,'/api/blog/community/articles/b%2Fc/comments');
  const other=counters(()=>({counts:{d:7}}));
  const {hosts,stop}=other.show('d');
  stop();
  await settle();
  assert.equal(other.requests[0].signal.aborted,true);
  assert.equal(hosts[0].hidden,true);
  other.show('d');
  await settle();
  assert.equal(other.requests.length,2);
});

test('transient errors never fan out to legacy requests or poison the next visit',async()=>{
  for(const failure of [429,500,503,{},{counts:{}},new Error('offline')]){
    let ready=false;
    const {requests,show}=counters(()=>{
      if(ready)return {counts:{a:0,b:8}};
      if(failure instanceof Error)throw failure;
      return failure;
    });
    const first=show('a','b');
    await settle();
    assert.equal(requests.length,1);
    assert.ok(first.hosts.every(h=>h.hidden && !h.span.textContent));
    ready=true;
    const second=show('a','b');
    await settle();
    assert.equal(requests.length,2);
    assert.deepEqual(requests[1].ids,['a','b']);
    assert.equal(second.hosts[0].hidden,true);
    assert.equal(second.hosts[1].span.textContent,'8');
  }
});
