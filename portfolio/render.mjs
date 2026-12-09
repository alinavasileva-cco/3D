import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});
let browser;
try {
 await new Promise(r=>setTimeout(r,1300));
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
 page.on('pageerror',e=>console.log('Page error:',e.message));
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,300))});
 await page.goto('http://127.0.0.1:8765/portfolio-view.html?design=my-office',{waitUntil:'domcontentloaded',timeout:90000});
 await page.waitForFunction(()=>window.theCaseCapture && window.cabinetCycles?.check().ready,{},{timeout:180000});
 await page.waitForTimeout(3000);
 const frames=await page.evaluate(async()=>{
  const results=await window.theCaseCapture();
  return Promise.all(results.map(async f=>{
   const image=await createImageBitmap(f.blob);const c=document.createElement('canvas');c.width=f.width;c.height=f.height;c.getContext('2d').drawImage(image,0,0);image.close();
   return {id:f.id,width:f.width,height:f.height,data:c.toDataURL('image/jpeg',.91).split(',')[1]};
  }));
 });
 if(frames.length!==6)throw Error('Expected six frames, received '+frames.length);
 await mkdir('dist/portfolio/renders',{recursive:true});
 for(const f of frames){const bytes=Buffer.from(f.data,'base64');if(bytes.length<12000||bytes[0]!==255||bytes[1]!==216)throw Error('Invalid render '+f.id);await writeFile('dist/portfolio/renders/'+f.id+'.jpg',bytes);console.log(f.id,f.width,f.height,bytes.length);}
} finally {await browser?.close();server.kill();}
