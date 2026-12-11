// usage: node render.js <opening|closing> [preview t1,t2,...]
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const ffmpeg = require('ffmpeg-static');
const { buildScene } = require('./scene');

const PROJ = '/Users/simonacorreale/Desktop/music/music';
const MUSIC = path.join(PROJ, 'edit/gr0za-christmas-christmas-music-639246.mp3');
const FPS = 30;

const JOBS = {
  opening: {
    svg: path.join(PROJ, '2.svg'),
    out: path.join(PROJ, 'output/Natale_Apertura_16x9.mp4'),
    audio: { start: 0.35, fadeOutStart: 10.3, fadeOutDur: 1.7 },
    cfg: {
      seed: 11, duration: 12,
      fadeIn: 0.8, fadeOut: [11.1, 0.9],
      diamond: [0.2, 1.6, 1.3], bauble: [0.7, 1.6, 1.1],
      glow: [1.2, 1.6],
      logo: [2.9, 1.0],
      bands: [[372, 478], [486, 600], [606, 722], [750, 830]],
      text: [3.5, 0.45, 1.3],
      shine: [[6.4, 1.5], [9.3, 1.5]],
      sparkles: [4.4, 10.8], sparkleCount: 50,
    },
  },
  closing: {
    svg: path.join(PROJ, '1.svg'),
    out: path.join(PROJ, 'output/Natale_Chiusura_16x9.mp4'),
    // last part of the track: the song ends naturally (~306s)
    audio: { start: 294.6, fadeOutStart: 12.2, fadeOutDur: 0.8 },
    cfg: {
      seed: 23, duration: 13, tileOrder: 'top',
      fadeIn: 0.8, fadeOut: [11.6, 1.4],
      diamond: [0.2, 1.4, 1.3], bauble: [0.6, 1.4, 1.1],
      glow: [1.1, 1.6],
      logo: [2.7, 1.0],
      text: [3.3, 0, 1.6],
      shine: [[5.3, 1.5], [8.4, 1.5]],
      sparkles: [4.2, 11.2], sparkleCount: 44,
    },
  },
};

(async () => {
  const name = process.argv[2];
  const job = JOBS[name];
  const preview = process.argv[3] === 'preview';
  const html = buildScene(job.svg, job.cfg);
  const htmlPath = path.join(__dirname, name + '.html');
  fs.writeFileSync(htmlPath, html);

  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: 'new',
    args: ['--hide-scrollbars', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('PAGE ERROR', e.message));
  await page.goto('file://' + htmlPath);
  await page.waitForFunction('window.__ready === true');

  if (preview) {
    const times = process.argv[4].split(',').map(Number);
    for (const t of times) {
      await page.evaluate(t => window.render(t), t);
      await page.screenshot({ path: path.join(__dirname, `prev_${name}_${t}.jpg`), type: 'jpeg', quality: 80 });
    }
    await browser.close();
    return;
  }

  fs.mkdirSync(path.dirname(job.out), { recursive: true });
  const D = job.cfg.duration;
  const a = job.audio;
  const ff = spawn(ffmpeg, [
    '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-ss', String(a.start), '-t', String(D), '-i', MUSIC,
    '-filter:a', `afade=t=in:st=0:d=0.3,afade=t=out:st=${a.fadeOutStart}:d=${a.fadeOutDur}`,
    '-map', '0:v', '-map', '1:a',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', '-t', String(D), job.out,
  ], { stdio: ['pipe', 'inherit', 'pipe'] });
  let errLog = '';
  ff.stderr.on('data', d => { errLog += d; });

  const N = Math.round(D * FPS);
  for (let i = 0; i < N; i++) {
    await page.evaluate(t => window.render(t), i / FPS);
    const buf = await page.screenshot({ type: 'png', optimizeForSpeed: true });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 60 === 0) console.log(`${name}: frame ${i}/${N}`);
  }
  ff.stdin.end();
  const code = await new Promise(r => ff.on('close', r));
  await browser.close();
  if (code !== 0) { console.error(errLog.slice(-3000)); process.exit(1); }
  console.log('done', job.out);
})();
