// Usage:
//   node render.js stills out_dir t1 t2 ...        (seconds, global timeline)
//   node render.js range from_frame to_frame out.mp4
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

(async () => {
  const [mode, ...args] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('console', m => { const t = m.text(); if (!t.includes('GPU stall') && !t.includes('GL Driver')) console.log('[page]', t); });
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  await page.goto('file://' + path.join(__dirname, 'index.html'));
  await page.waitForFunction('window.READY === true', null, { timeout: 120000 });
  const grab = async (f) => {
    const b64 = await page.evaluate((f) => { window.renderFrame(f); return window.OUT.toDataURL('image/jpeg', .94).split(',')[1]; }, f);
    return Buffer.from(b64, 'base64');
  };
  if (mode === 'stills') {
    const [dir, ...ts] = args; fs.mkdirSync(dir, { recursive: true });
    for (const t of ts) { const f = Math.round(parseFloat(t) * 30); fs.writeFileSync(path.join(dir, `t${String(t).padStart(6, '0')}.jpg`), await grab(f)); }
  } else if (mode === 'range') {
    const [a, b, out] = args; const from = +a, to = Math.min(+b, await page.evaluate('window.TOTAL_FRAMES'));
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-pix_fmt', 'yuv420p', '-r', '30', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    if (from > 0) await page.evaluate((f) => window.renderFrame(f), from - 1);  // warm motion-blur history
    const t0 = Date.now();
    for (let f = from; f < to; f++) {
      const buf = await grab(f);
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if ((f - from) % 60 === 0) console.log(`${out}: frame ${f}/${to} ${((Date.now() - t0) / Math.max(1, f - from)).toFixed(0)} ms/f`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
  }
  await browser.close();
})();
