import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir, stat, writeFile } from 'node:fs/promises';
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});let browser;
try{
 await new Promise(r=>setTimeout(r,1200));
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
 page.on('pageerror',e=>console.log('Page error:',e.message));
 await page.goto('http://127.0.0.1:8765/portfolio/?capture=1',{waitUntil:'domcontentloaded',timeout:90000});
 await page.waitForFunction(()=>window.portfolioTest?.ids.length===5,{},{timeout:90000});
 const ids=await page.evaluate(()=>window.portfolioTest.ids);
 if(await page.locator('.piece .number,.piece .maker,.piece .meta,#jay157').count())throw Error('Unwanted labels or product');
 if(await page.locator('.header-cta').getAttribute('href')!=='https://t.me/AlinaVasileva')throw Error('Telegram link missing');
 if(await page.locator('.cabinet-link a').getAttribute('href')!=='../?design=my-office')throw Error('Cabinet link missing');
 await mkdir('dist/portfolio/renders',{recursive:true});
 for(const id of ids){
  const card=page.locator('#'+id);await card.scrollIntoViewIfNeeded();
  await page.evaluate(id=>window.portfolioTest.activate(id),id);
  await page.waitForFunction(id=>document.querySelector('[data-id="'+id+'"]')?.dataset.ready==='true',id,{timeout:90000});
  const photo=card.locator('.original img');await photo.evaluate(img=>img.decode());if(await photo.evaluate(img=>img.naturalWidth)<100)throw Error('Original too small '+id);
  const qa=await page.evaluate(id=>window.portfolioTest.qa(id),id);if(qa.shadows||qa.casters||qa.receivers)throw Error('Shadows enabled '+id);console.log('Overcast lighting, no shadows, original materials:',id,JSON.stringify(qa));
  // Read the actual WebGL pixels, never the DOM: labels and controls cannot be baked in.
  const data=await page.evaluate(id=>window.portfolioTest.frame(id),id);
  await writeFile('dist/portfolio/renders/'+id+'.png',Buffer.from(data.split(',')[1],'base64'));
  if((await stat('dist/portfolio/renders/'+id+'.png')).size<7000)throw Error('Invalid render '+id);
  const corners=await page.evaluate(async data=>{const im=new Image();im.src=data;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);return [[4,4],[im.width-5,4],[4,im.height-5],[im.width-5,im.height-5]].map(([a,b])=>Array.from(x.getImageData(a,b,1,1).data))},data);
  if(corners.some(c=>c.slice(0,3).some(v=>v<248)))throw Error('Nonuniform studio background '+id+JSON.stringify(corners));
  let prev=await page.evaluate(id=>window.portfolioTest.angle(id),id),total=0;
  for(let i=0;i<8;i++){await card.locator('.next').click();const next=await page.evaluate(id=>window.portfolioTest.angle(id),id);let d=Math.atan2(Math.sin(next-prev),Math.cos(next-prev));if(Math.abs(d-Math.PI/4)>.03)throw Error('Rotation step '+id+' '+d);total+=d;prev=next;}
  if(Math.abs(total-2*Math.PI)>.04)throw Error('Full rotation failed '+id);
  console.log('360-degree rotation and uniform white corners verified:',id,JSON.stringify(corners));
  const layout=await card.evaluate(c=>{const [a,b]=c.querySelectorAll('.panel');const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return {widths:[x.width,y.width],heights:[x.height,y.height],top:[x.top,y.top],backgrounds:[getComputedStyle(a).backgroundColor,getComputedStyle(b).backgroundColor]}});if(Math.abs(layout.widths[0]-layout.widths[1])>1||Math.abs(layout.top[0]-layout.top[1])>1||Math.abs(layout.heights[0]-layout.heights[1])>1||layout.backgrounds[0]!==layout.backgrounds[1])throw Error('Unaligned pair '+id+JSON.stringify(layout));console.log('Verified original, GLB, screenshot, rotation, alignment and background:',id,JSON.stringify(layout));
  await page.evaluate(id=>window.portfolioTest.release(id),id);
 }
 await page.setViewportSize({width:390,height:844});await page.reload();await page.waitForFunction(()=>window.portfolioTest?.ids.length===5);if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Mobile horizontal overflow');console.log('Mobile layout verified');
}finally{await browser?.close();server.kill();}
