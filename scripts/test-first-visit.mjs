// node scripts/test-first-visit.mjs [blog-origin]. Keep tests entirely local.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { noticeVersion } from './visited-browser.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE_PATH
  ? pathToFileURL(process.env.PLAYWRIGHT_MODULE_PATH).href : 'playwright');
const origin = process.argv[2] || 'http://127.0.0.1:4321';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const browser = await chromium.launch({ channel: 'msedge', headless: true, args:['--enable-unsafe-swiftshader'] });
async function visit(mode, viewport = { width: 1366, height: 768 }) {
  const ctx = await browser.newContext({ viewport, javaScriptEnabled: mode !== 'nojs',
    reducedMotion: mode === 'still' ? 'reduce' : 'no-preference' });
  const p = await ctx.newPage();
  const requested = [];
  const errors = [];
  p.on('pageerror', error => errors.push(error.message));
  await ctx.route('**/*', r => {
    const url = new URL(r.request().url());
    requested.push(url.href);
    if (mode === 'fault' && url.pathname.endsWith('/stand.json')) return r.abort();
    if (url.origin !== origin) return r.abort();
    if (/^\/(api|community|music)\//.test(url.pathname)) return r.fulfill({ json: { data: [], items: [], success: true } });
    return r.continue();
  });
  await p.addInitScript(({mode,version}) => {
    if (window !== window.top || !/^https?:$/.test(location.protocol)) return;
    if (mode === 'lite') localStorage.setItem('tonks-lite','1');
    if (mode === 'seen') localStorage.setItem('welcome_shown_version',version);
    if (mode === 'old') localStorage.setItem('welcome_shown_version','0.0');
    if (mode === 'old') localStorage.setItem('tonks_community_identity','a'.repeat(32));
    const AudioClass = window.Audio;
    window.Audio = class extends AudioClass { constructor(...args) { super(...args); window.testClip = this; } };
  }, {mode, version:noticeVersion});
  await p.goto(origin, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const dialog = p.locator('dialog.blog-welcome[open]');
  const choice = name => p.getByRole('button', {name,exact:true});
  const end = async () => { await ctx.close(); assert.deepEqual(errors,[]); };
  return {ctx,p,dialog,choice,requested,end};
}
const rig = x => /\/(?:assets|utils)\/welcome\/|\/(?:mouth|actor)\./.test(x);
const assets = list => list.filter(x => rig(x) || /\/(?:nichika|hello|declined)(?:\.[^/]+)?\.(?:mp3|webp)$/.test(x));
const stats = list => list.filter(x => /clarity\.ms|googletagmanager\.com/.test(x));
try {
  for (const mode of ['lite','seen','nojs']) {
    const {ctx,p,dialog,requested,end} = await visit(mode);
    await p.waitForTimeout(2600);
    assert.equal(await dialog.count(),0,mode);
    assert.ok(await p.locator('.post-card__title').count() > 0,mode);
    assert.deepEqual(assets(requested),[]);
    assert.deepEqual(stats(requested),[]);
    assert.ok(!requested.some(x => x.includes('notice-bridge.html')));
    assert.equal((await ctx.cookies()).length,0);
    await end();
  }
  {
    const {ctx,p,dialog,requested,choice,end} = await visit('old');
    await dialog.waitFor();
    assert.equal((await ctx.cookies()).length,0);
    assert.deepEqual(stats(requested),[]);
    await choice('我知道了').click();
    await dialog.waitFor({ state:'hidden' });
    const keys = Object.fromEntries((await ctx.cookies()).map(x => [x.name,x.value]));
    assert.equal(keys.tonks_consent,'allow');
    assert.equal(keys.tonks_notice,noticeVersion);
    assert.ok(keys.tonks_theme);
    assert.equal(keys.tonks_community_identity,'a'.repeat(32));
    await p.waitForTimeout(1400);
    assert.ok(stats(requested).length);
    await end();
  }
  {
    const {ctx,p,dialog,requested,choice,end} = await visit('new');
    await dialog.waitFor();
    const canvas = p.locator('.bw-ready:not(.bw-still) canvas');
    await canvas.waitFor({timeout:10000});
    assert.ok(await canvas.evaluate(c => c.height > 300 && !c.getContext('webgl').isContextLost()));
    assert.equal(requested.filter(url => url.endsWith('/sheet.webp')).length,1);
    assert.ok(!requested.some(x => /declined.*\.mp3$/.test(x)));
    await choice('拒绝').click();
    await p.waitForFunction(() => window.testClip.currentTime > .3);
    await p.locator('.bw-voice').click();
    await p.waitForTimeout(160);
    await p.locator('.bw-voice').click();
    await p.waitForTimeout(1400);
    assert.equal(await dialog.count(),1);
    assert.equal(await p.evaluate(() => window.testClip.paused),false);
    await dialog.waitFor({ state:'hidden' });
    assert.equal(await p.locator('.bw-portrait canvas').count(),0);
    assert.equal(await p.evaluate(() => localStorage.getItem('welcome_shown_version')), noticeVersion);
    assert.equal((await ctx.cookies()).length,0);
    assert.deepEqual(stats(requested),[]);
    await end();
  }
  {
    const {dialog,requested,end} = await visit('new',{width:375,height:560});
    await dialog.waitFor();
    assert.equal(assets(requested).some(x=>rig(x) || x.endsWith('.webp')),false);
    await end();
  }
  for (const mode of ['still','fault']) {
    const {p,requested,choice,end} = await visit(mode);
    await p.locator('.bw-still').waitFor();
    if (mode === 'still') assert.ok(!requested.some(rig));
    await choice('我知道了').click();
    await p.locator('dialog.blog-welcome').waitFor({state:'detached'});
    await end();
  }
  console.log('Welcome actor, fallback, consent, decline audio, minimal, no JS, compact and returning readers passed.');
} finally { await browser.close(); }
