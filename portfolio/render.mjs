import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});let browser;
try{
 await new Promise(r=>setTimeout(r,1200));
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
 page.on('pageerror',e=>console.log('Page error:',e.message));
 await page.goto('http://127.0.0.1:8765/portfolio/?capture=1',{waitUntil:'domcontentloaded',timeout:90000});
 await page.waitForFunction(()=>window.portfolioTest?.ids.length===6,{},{timeout:90000});
 const ids=await page.evaluate(()=>window.portfolioTest.ids);
 await mkdir('dist/portfolio/renders',{recursive:true});
 for(const id of ids){
  const card=page.locator('#'+id);await card.scrollIntoViewIfNeeded();
  await page.evaluate(id=>window.portfolioTest.activate(id),id);
  await page.waitForFunction(id=>document.querySelector('[data-id="'+id+'"]')?.dataset.ready==='true',id,{timeout:90000});
  const photo=card.locator('.original img');await photo.evaluate(img=>img.decode());if(await photo.evaluate(img=>img.naturalWidth)<100)throw Error('Original too small '+id);
  const stage=card.locator('.stage');await stage.screenshot({path:'dist/portfolio/renders/'+id+'.jpg',type:'jpeg',quality:92,timeout:60000});
  if((await stat('dist/portfolio/renders/'+id+'.jpg')).size<7000)throw Error('Invalid render '+id);
  const before=await page.evaluate(id=>window.portfolioTest.angle(id),id);await card.locator('.next').click();const after=await page.evaluate(id=>window.portfolioTest.angle(id),id);if(Math.abs(before-after)<.2)throw Error('Rotation did not change camera '+id);
  const layout=await card.evaluate(c=>{const [a,b]=c.querySelectorAll('.panel');const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return {widths:[x.width,y.width],heights:[x.height,y.height],top:[x.top,y.top],backgrounds:[getComputedStyle(a).backgroundColor,getComputedStyle(b).backgroundColor]}});if(Math.abs(layout.widths[0]-layout.widths[1])>1||Math.abs(layout.top[0]-layout.top[1])>1||Math.abs(layout.heights[0]-layout.heights[1])>1||layout.backgrounds[0]!==layout.backgrounds[1])throw Error('Unaligned pair '+id+JSON.stringify(layout));console.log('Verified original, GLB, screenshot, rotation, alignment and background:',id,JSON.stringify(layout));
  await page.evaluate(id=>window.portfolioTest.release(id),id);
 }
 await page.setViewportSize({width:390,height:844});await page.reload();await page.waitForFunction(()=>window.portfolioTest?.ids.length===6);if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Mobile horizontal overflow');console.log('Mobile layout verified');
}finally{await browser?.close();server.kill();}
