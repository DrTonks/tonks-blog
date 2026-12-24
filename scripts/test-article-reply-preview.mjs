import { asReturningReader } from './visited-browser.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE_PATH?pathToFileURL(process.env.PLAYWRIGHT_MODULE_PATH).href:'playwright');
const origin=process.env.COMMENT_TEST_ORIGIN || 'http://127.0.0.1:4333';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const browser=await chromium.launch({channel:'msedge',headless:true});

function comment(id,root=id){
  return {id,root_id:root,parent_id:id===root?null:root,nickname:'读者',content:`留言 ${id}`,
    created_at:'2026-09-01',status:'published',website:'',quote:'',block_id:null};
}

// Arm before the input so the first and last rendered frames are both measured.
async function measureToggle(panel,activate){
  const recording=await panel.evaluateHandle(el=>{
    const toggle=document.querySelector(`[aria-controls="${el.id}"]`);
    const samples=[];
    function sample(){samples.push({height:el.getBoundingClientRect().height,opacity:Number(getComputedStyle(el).opacity)});}
    sample();
    const done=new Promise(resolve=>toggle.addEventListener('click',()=>{
      let frame;
      const tick=()=>{sample();frame=requestAnimationFrame(tick);};
      tick();
      Promise.allSettled(el.getAnimations().map(animation=>animation.finished)).then(()=>{
        cancelAnimationFrame(frame);
        sample();
        resolve(samples);
      });
    },{once:true}));
    return {done};
  });
  try{
    await activate();
    return await recording.evaluate(record=>record.done);
  }finally{await recording.dispose();}
}

function assertAnimated(samples,opening){
  const [closed,expanded]=opening?[samples[0],samples.at(-1)]:[samples.at(-1),samples[0]];
  assert.equal(closed.height,0);
  assert.equal(closed.opacity,0);
  assert(expanded.height>0);
  assert.equal(expanded.opacity,1);
  assert(samples.some(s=>s.height>0 && s.height<expanded.height && s.opacity>0 && s.opacity<1),
    'Expected a rendered frame with intermediate height and opacity');
}

try{
  for(const mobile of [false,true]){
    const page=await browser.newPage({viewport:{width:mobile?390:1360,height:840},hasTouch:mobile});
    await asReturningReader(page);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    let firstPageReads=0, secondPageReads=0;
    const releasePage=Promise.withResolvers();
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.pathname.endsWith('/comments') && url.pathname.includes('/community/articles/')){
        const root=url.searchParams.get('root');
        if(root==='3'){
          if(url.searchParams.has('after')){
            secondPageReads++;
            if(mobile)await releasePage.promise;
            return route.fulfill({json:{success:true,comments:[comment(33,3)]}});
          }
          firstPageReads++;
          if(firstPageReads===1)return route.fulfill({status:503,json:{success:false,message:'读取失败'}});
          return route.fulfill({json:{success:true,comments:[comment(31,3),comment(32,3)],next_after:32}});
        }
        if(root==='2')return route.fulfill({json:{success:true,comments:[comment(21,2)]}});
        const block=await page.locator('.ac-paragraph-button').first().getAttribute('data-block');
        const roots=[comment(1),{...comment(2),reply_count:1},{...comment(3),reply_count:3}];
        return route.fulfill({json:{success:true,comments:roots,counts:{[block]:7},count:7}});
      }
      if(url.pathname.includes('/api/'))return route.fulfill({json:{success:true,views:{},likes:{},posts:[]}});
      return url.origin===origin?route.continue():route.abort();
    });
    await page.goto(origin+'/posts/writing-guide/',{waitUntil:'domcontentloaded'});
    const list=page.locator(mobile?'[data-ac-dialog-list]':'[data-ac-main-list]');
    if(mobile)await page.getByRole('button',{name:'查看本段 7 条评论'}).tap();
    const thread=list.locator(':scope > article').nth(2);
    await thread.scrollIntoViewIfNeeded();
    await thread.getByRole('button',{name:'重试'}).click();
    await thread.getByText('留言 31',{exact:true}).waitFor();
    const only=list.locator(':scope > article').nth(1);
    await only.getByText('留言 21',{exact:true}).waitFor();
    assert.equal(await only.locator('.ac-replies-toggle:visible').count(),0);
    assert.equal(await list.locator(':scope > article').first().locator('.ac-replies').count(),0);
    const visible=()=>thread.locator('.ac-replies article:visible .ac-comment-body').allTextContents();
    assert.deepEqual(await visible(),['留言 31']);
    const toggle=thread.locator('.ac-replies-toggle');
    assert.equal(await toggle.innerText(),'展开剩余 2 条回复');
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    const controlled=thread.getByRole('group',{includeHidden:true});
    assert.equal(await toggle.getAttribute('aria-controls'),await controlled.getAttribute('id'));
    const open=()=>mobile?toggle.tap():toggle.press('Enter');
    assertAnimated(await measureToggle(controlled,open),true);
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    if(!mobile)assert(await controlled.evaluate(el=>el===document.activeElement));
    assert.deepEqual(await visible(),['留言 31','留言 32']);
    await Promise.all([
      page.waitForRequest(req=>new URL(req.url()).searchParams.get('after')==='32'),
      thread.getByRole('button',{name:'加载更多回复'}).click(),
    ]);
    if(mobile){
      await toggle.tap();
      assert(await controlled.evaluate(el=>el.inert));
      await controlled.waitFor({state:'hidden'});
      assert.deepEqual(await visible(),['留言 31']);
      releasePage.resolve();
      await open();
    }
    const last=thread.getByText('留言 33',{exact:true});
    await last.waitFor();
    await controlled.evaluate(el=>Promise.allSettled(el.getAnimations().map(animation=>animation.finished)));
    const lastBounds=await last.boundingBox();
    assert((await toggle.boundingBox()).y >= lastBounds.y+lastBounds.height);
    assertAnimated(await measureToggle(controlled,()=>thread.getByRole('button',{name:'收起回复'}).click()),false);
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    assert.deepEqual(await visible(),['留言 31']);
    // Reverse an in-progress expansion; the panel must settle back at the preview.
    const reversed=await toggle.evaluate(async button=>{
      const panel=document.getElementById(button.getAttribute('aria-controls'));
      button.click();
      const opening=panel.getAnimations().find(a=>a.transitionProperty==='grid-template-rows');
      if(!opening)return false;
      opening.pause();
      opening.currentTime=opening.effect.getTiming().duration/2;
      const midHeight=panel.getBoundingClientRect().height;
      opening.play();
      button.click();
      await Promise.allSettled(panel.getAnimations().map(a=>a.finished));
      return midHeight>0 && panel.inert && panel.getBoundingClientRect().height===0;
    });
    assert(reversed);
    await page.emulateMedia({reducedMotion:'reduce'});
    const instantOpen=await measureToggle(controlled,open);
    assert.equal(instantOpen[0].height,0);
    assert(instantOpen[1].height>0 && instantOpen[1].opacity===1);
    assert.deepEqual(await visible(),['留言 31','留言 32','留言 33']);
    const instantClose=await measureToggle(controlled,()=>toggle.click());
    assert.equal(instantClose[1].height,0);
    assert.equal(instantClose[1].opacity,0);
    assert.equal(firstPageReads,2); // Includes the failed preview and its retry.
    assert.equal(secondPageReads,1);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(`PASS ${mobile?'touch paragraph dialog':'desktop footer'}: preview, retry, pagination, animated expand/collapse, reversal, reduced motion and cached reopen`);
  }
}finally{await browser.close();}
