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

try{
  for(const mobile of [false,true]){
    const page=await browser.newPage({viewport:{width:mobile?390:1360,height:840},hasTouch:mobile});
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
    await open();
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    if(!mobile)assert(await controlled.evaluate(el=>el===document.activeElement));
    assert.deepEqual(await visible(),['留言 31','留言 32']);
    await Promise.all([
      page.waitForRequest(req=>new URL(req.url()).searchParams.get('after')==='32'),
      thread.getByRole('button',{name:'加载更多回复'}).click(),
    ]);
    if(mobile){
      await toggle.tap();
      assert.deepEqual(await visible(),['留言 31']);
      releasePage.resolve();
      await open();
    }
    const last=thread.getByText('留言 33',{exact:true});
    await last.waitFor();
    const lastBounds=await last.boundingBox();
    assert((await toggle.boundingBox()).y >= lastBounds.y+lastBounds.height);
    await thread.getByRole('button',{name:'收起回复'}).click();
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    assert.deepEqual(await visible(),['留言 31']);
    await open();
    assert.deepEqual(await visible(),['留言 31','留言 32','留言 33']);
    assert.equal(firstPageReads,2); // Includes the failed preview and its retry.
    assert.equal(secondPageReads,1);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(`PASS ${mobile?'touch paragraph dialog':'desktop footer'}: default preview, retry, pagination, collapse and cached reopen`);
  }
}finally{await browser.close();}
