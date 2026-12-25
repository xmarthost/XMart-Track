// Render a promo page straight to MP4 (no frame files on disk).
//   node ../shared/render.js test  promo.html 1080 1920 1,5,12      -> check/t1.jpg ... (look at them!)
//   node ../shared/render.js video promo.html 1080 1920 55 out.mp4 [music.wav]
// The page must define window.render(t) (t in seconds) and may define window.READY (a promise).
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

(async () => {
  const [, , mode, page, W, H, a, out, audio] = process.argv;
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.error('PAGE ERROR:', e.message));
  await p.goto('file://' + path.resolve(page));
  await p.evaluate(async () => { if (window.READY) await window.READY; if (window.KIT) await window.KIT.ready; });
  await p.waitForTimeout(1000);
  if (mode === 'test') {
    fs.mkdirSync('check', { recursive: true });
    for (const t of a.split(',').map(Number)) {
      await p.evaluate((t) => window.render(t), t);
      await p.screenshot({ path: `check/t${t}.jpg`, type: 'jpeg', quality: 80 });
    }
  } else {
    const fps = 30, n = Math.round(+a * fps);
    const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-'];
    if (audio) args.push('-i', audio);
    args.push('-c:v', 'libx264', '-profile:v', 'high', '-crf', '19', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-g', '15', '-bf', '2');
    if (audio) args.push('-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest');
    args.push('-movflags', '+faststart', out);
    const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < n; i++) {
      await p.evaluate((t) => window.render(t), i / fps);
      const buf = await p.screenshot({ type: 'jpeg', quality: 92 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if (i % 150 === 0) console.log(`frame ${i}/${n}`);
    }
    ff.stdin.end();
    await new Promise((r) => ff.on('close', r));
    console.log('done', out);
  }
  await browser.close();
})();
