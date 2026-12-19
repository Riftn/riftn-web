import { createRequire } from 'node:module';
import fs from 'node:fs/promises';

const require = createRequire(`${process.env.PERFORMANCE_BROWSER_ROOT}/package.json`);
const { chromium } = require('playwright');
const browser = await chromium.launch();
await fs.mkdir('performance-results', { recursive: true });
const results = [];
// Profile before navigation. Correlate renderer tasks with CPU samples using
// Chrome's monotonic clock, and save only asset names and code locations.
async function measureStartup() {
  const context = await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  await cdp.send('Profiler.enable');
  await page.addInitScript(() => {
    performance.mark('phone-profile-entry');
    window.vitals = {};
    for (const type of ['longtask','largest-contentful-paint','paint','long-animation-frame']) {
      window.vitals[type] = [];
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) window.vitals[type].push({
          at:Math.round(e.startTime),ms:Math.round(e.duration),render:e.renderStart,style:e.styleAndLayoutStart,
          element:e.element?.tagName,scripts:e.scripts?.map(s=>[s.sourceURL?.split('?')[0].split('/').pop(),s.sourceFunctionName,s.sourceCharPosition,Math.round(s.duration),Math.round(s.forcedStyleAndLayoutDuration)])
        });
      }).observe({type,buffered:true});
    }
  });
  const events=[];
  cdp.on('Tracing.dataCollected', e=>events.push(...e.value));
  for (const [visit,route] of [['app-cold','/app'],['app-warm','/app'],['home-cold','/']]) {
    if (visit==='home-cold') {
      await cdp.send('Network.clearBrowserCache');
      await cdp.send('Storage.clearDataForOrigin',{origin:'https://riftn.com',storageTypes:'all'});
    }
    const version=await (await context.request.get('https://riftn.com/version.json')).json();
    events.length=0;
    await cdp.send('Tracing.start',{categories:'devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing,v8.execute',transferMode:'ReportEvents'});
    await cdp.send('Profiler.start');
    await page.goto('https://riftn.com'+route,{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(5000);
    const {profile:p}=await cdp.send('Profiler.stop');
    const done=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));
    await cdp.send('Tracing.end');
    await done;
    const vitals=await page.evaluate(()=>window.vitals);
    const mark=events.find(e=>e.name==='phone-profile-entry');
    if (!mark) throw Error('Missing renderer marker');
    const main=events.filter(e=>e.pid===mark.pid&&e.tid===mark.tid);
    const nodes=new Map(p.nodes.map(n=>[n.id,n]));
    for(const n of p.nodes) for(const id of n.children||[]) nodes.get(id).parent=n.id;
    let ts=p.startTime;
    const samples=p.samples.map((id,i)=>({id,ts:ts+=p.timeDeltas[i]}));
    const start=main.find(e=>e.name==='navigationStart')?.ts || mark.ts - (await page.evaluate(()=>performance.getEntriesByName('phone-profile-entry')[0].startTime))*1000;
    const tasks=vitals.longtask.map(t=>({ts:start+t.at*1000,dur:t.ms*1000})).sort((a,b)=>b.dur-a.dur).slice(0,12).map(t=>{
      const end=t.ts+t.dur;
      const spans=main.filter(e=>e!==t&&e.ts>=t.ts&&e.ts<end&&e.dur>5000).sort((a,b)=>b.dur-a.dur).slice(0,12).map(e=>[e.name,Math.round(e.dur/1000)]);
      const counts=new Map();
      for(const s of samples) if(s.ts>=t.ts&&s.ts<end) counts.set(s.id,(counts.get(s.id)||0)+1);
      const stacks=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,12).map(([id,count])=>{
        const stack=[];
        for(let n=nodes.get(id);n&&stack.length<16;n=nodes.get(n.parent)){
          const f=n.callFrame;
          stack.push([f.url.split('?')[0].split('/').pop(),f.functionName,f.lineNumber+1,f.columnNumber+1]);
        }
        return {count,stack};
      });
      return {at:Math.round((t.ts-start)/1000),ms:Math.round(t.dur/1000),cpu:t.tdur==null?null:Math.round(t.tdur/1000),spans,stacks};
    });
    const data={visit,revision:version.id,vitals,tasks};
    await fs.writeFile('performance-results/'+visit+'-profile.json',JSON.stringify({start,p}));
    await fs.writeFile('performance-results/'+visit+'.json',JSON.stringify(data,null,2));
    console.log('Phone startup',visit,version.id,JSON.stringify(tasks.slice(0,2).map(t=>[t.ms,t.cpu,t.spans.slice(0,5),t.stacks.slice(0,3)])));
  }
  await context.close();
}
await measureStartup();
try {
  for (const device of ['desktop', 'phone']) {
    const context = await browser.newContext({
      viewport: device === 'phone' ? { width: 393, height: 852 } : { width: 1440, height: 900 },
      isMobile: device === 'phone', hasTouch: device === 'phone',
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    if (device === 'phone') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.addInitScript(() => {
      window.audit = { longTasks: [], lcp: [], shifts: [] };
      for (const [type, field] of [['longtask', 'longTasks'], ['largest-contentful-paint', 'lcp'], ['layout-shift', 'shifts']]) {
        new PerformanceObserver(list => window.audit[field].push(...list.getEntries().map(e => ({
          startTime: e.startTime, duration: e.duration, value: e.value,
          hadRecentInput: e.hadRecentInput,
        })))).observe({ type, buffered: true });
      }
      performance.setResourceTimingBufferSize(3000);
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const visit of ['cold', 'warm']) {
      const version = await (await context.request.get('https://riftn.com/version.json')).json();
      const started = Date.now();
      await page.goto('https://riftn.com/app', { waitUntil: 'domcontentloaded' });
      const author = page.getByRole('button', { name: /^View .+'s profile$/ }).first();
      await author.waitFor({ state: 'visible', timeout: 60000 });
      const feedVisibleMs = Date.now() - started;
      await page.waitForTimeout(4000);
      const load = await page.evaluate(() => ({
        navigation: performance.getEntriesByType('navigation')[0].toJSON(),
        paint: performance.getEntriesByType('paint').map(e => e.toJSON()),
        ...window.audit,
        resources: performance.getEntriesByType('resource').map(e => ({
          name: e.name.split('?')[0], startTime: e.startTime, duration: e.duration,
          transferSize: e.transferSize, decodedBodySize: e.decodedBodySize, initiatorType: e.initiatorType,
        })),
        nodes: document.querySelectorAll('*').length,
        localeRequests: performance.getEntriesByName('locale-pack-request').map(e => ({ startTime: e.startTime, ...e.detail })),
      }));
      // Sample frames while real wheel/touch gestures move the production feed.
      await page.evaluate(() => {
        window.audit.frames = [];
        window.audit.sampling = true;
        let last = performance.now();
        const frame = now => {
          window.audit.frames.push(now - last); last = now;
          if (window.audit.sampling) requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      });
      const scrollStarted = await page.evaluate(() => performance.now());
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.start');
      const timeline = [];
      cdp.on('Tracing.dataCollected', ({ value }) => timeline.push(...value));
      const categories = 'devtools.timeline,v8.execute' + (process.env.PERFORMANCE_INVALIDATIONS === '1' ? ',disabled-by-default-devtools.timeline.invalidationTracking' : '');
      await cdp.send('Tracing.start', { categories, transferMode: 'ReportEvents' });
      for (let i = 0; i < 12; i++) {
        if (device === 'phone') {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: 650 }] });
          for (let step = 1; step <= 8; step++) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y: 650 - step * 55 }] });
            await page.waitForTimeout(25);
          }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else {
          await page.mouse.move(720, 650);
          await page.mouse.wheel(0, 550);
        }
        await page.waitForTimeout(150);
      }
      const scroll = await page.evaluate(start => {
        window.audit.sampling = false;
        const frames = window.audit.frames.slice().sort((a, b) => a - b);
        return {
          top: Math.max(window.scrollY, document.body.scrollTop, document.documentElement.scrollTop),
          p95FrameMs: frames[Math.floor(frames.length * .95)], maxFrameMs: frames.at(-1),
          framesOver50ms: frames.filter(x => x > 50).length, frames: frames.length,
          longTasks: window.audit.longTasks.filter(x => x.startTime >= start),
          nodes: document.querySelectorAll('*').length,
        };
      }, scrollStarted);
      const { profile } = await cdp.send('Profiler.stop');
      const traced = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
      await cdp.send('Tracing.end');
      await traced;
      cdp.removeAllListeners('Tracing.dataCollected');
      await fs.writeFile(`performance-results/${device}-${visit}.cpuprofile`, JSON.stringify(profile));
      await fs.writeFile(`performance-results/${device}-${visit}-timeline.json`, JSON.stringify(timeline));
      await page.screenshot({ path: `performance-results/${device}-${visit}-scroll.png` });
      const login = page.locator('[data-login-modal]:visible').first();
      if (await login.isVisible()) {
        await page.keyboard.press('Escape');
        await login.waitFor({state:'hidden',timeout:5000});
      }
      await page.evaluate(() => { window.scrollTo(0, 0); document.body.scrollTop = 0; });
      // A concurrent production release can announce itself over the first
      // author's button. Dismiss the notice as a reader would before navigating.
      const closeToast = page.getByRole('button', { name: 'Close toast', exact: true });
      for (const toast of await closeToast.all()) if (await toast.isVisible()) await toast.click();
      const navigationStarted = Date.now();
      await author.click();
      await page.waitForURL(url => url.pathname !== '/app');
      await page.locator('[data-swipe-back]').filter({ visible: true }).first().waitFor({ timeout: 30000 });
      const profileShellMs = Date.now() - navigationStarted;
      const backStarted = Date.now();
      await page.goBack();
      await author.waitFor({ state: 'visible' });
      const backMs = Date.now() - backStarted;
      results.push({ version, device, visit, scrollValid: scroll.top > 100, cpuSlowdown: device === 'phone' ? 4 : 1, feedVisibleMs, profileShellMs, backMs, load, scroll, errors: [...errors] });
      console.log(JSON.stringify({ device, visit, feedVisibleMs, profileShellMs, backMs, scroll }));
    }
    await context.close();
  }
} finally {
  await fs.writeFile('performance-results/results.json', JSON.stringify(results, null, 2));
  await browser.close();
}
