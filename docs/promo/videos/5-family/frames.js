const { chromium } = require('playwright');
const path=require('path');
(async()=>{
 const [,, mode, outDir, from, to, fps] = process.argv;
 const b=await chromium.launch();
 const p=await b.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1});
 await p.goto('file://'+path.resolve('promo.html'));
 await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(1200);
 const times = mode==='test' ? from.split(',').map(Number) : null;
 if(times){for(const t of times){await p.evaluate(t=>render(t),t);await p.screenshot({path:`${outDir}/t${t}.jpg`,type:'jpeg',quality:85})}}
 else{const F=+fps;for(let i=+from;i<+to;i++){await p.evaluate(t=>render(t),i/F);await p.screenshot({path:`${outDir}/${String(i).padStart(5,'0')}.jpg`,type:'jpeg',quality:92})}}
 await b.close();
})();
