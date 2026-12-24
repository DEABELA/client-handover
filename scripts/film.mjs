// Films a walkthrough of a real website: opens it in a browser, does each step with a visible pointer, and makes an MP4 with a
// title card, captions and an end card. record.mjs decides what to film. One take can become a video in several languages.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { brandOf, dataUri, die, escapeHtml, inkOn, readJson } from './lib.mjs';
import { findFfmpeg, loadChromium, locate, sessionOf } from './media.mjs';
import { isRtl } from './words.mjs';

const SCALE = 1.5; // 1280x720 page, 1920x1080 video

/** Reads handover/walkthroughs/<key>.json and the handover.json that goes with it. */
export function readWalkthrough(file) {
  const spec = readJson(file);
  if (!spec.key || !spec.start_url || !Array.isArray(spec.steps)) die('The walkthrough needs "key", "start_url" and "steps".');
  if (!/^[a-z0-9-]+$/i.test(spec.key)) die('"key" may only use letters, numbers and dashes.');
  const root = path.join(path.dirname(path.resolve(file)), '..');
  const infoFile = path.join(root, 'handover.json');
  return { spec, root, info: fs.existsSync(infoFile) ? readJson(infoFile) : {} };
}

/**
 * versions: one video each: { key, lang, title, description, captions: [one per step], words, speech }
 * speech:   { rate, clips: Map(text => Float32Array), notice }, or null. Without it, the captions are drawn into the picture.
 * options:  blur (CSS selectors), pictures (also save a picture of each step), credit (the "Made with" line), burn, headed
 */
export async function film({ spec, root, info, versions, blur = [], pictures = false, credit = true, burn = false, headed = false }) {
  const outDir = path.join(root, 'videos');
  const brand = brandOf(info);
  const logo = brand.logo ? dataUri(path.resolve(root, brand.logo)) : '';
  const { width, height } = spec.viewport || { width: 1280, height: 720 };
  const chromium = await loadChromium();
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) die('ffmpeg is not installed. Ask first, then run: npm i -D ffmpeg-static');
  fs.mkdirSync(outDir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(outDir, `.rec-${spec.key}-`));
  const cleanUp = () => fs.rmSync(tmp, { recursive: true, force: true });
  const spokenMs = (v, text) => (v.speech?.clips.has(text) ? (v.speech.clips.get(text).length / v.speech.rate) * 1000 : text ? 900 + text.length * 45 : 0);

  // ---------- What gets drawn on top of the page ----------
  const OVERLAY = `(() => {
  if (window.__ho || window.top !== window) return;
  const s = document.createElement('style');
  s.textContent = \`
    #__ho_c{position:fixed;z-index:2147483647;left:0;top:0;width:30px;height:30px;pointer-events:none;margin:-3px 0 0 -4px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.4));transition:left .7s cubic-bezier(.45,.05,.2,1),top .7s cubic-bezier(.45,.05,.2,1)}
    .__ho_r{position:fixed;z-index:2147483646;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:${brand.accent};opacity:.75;pointer-events:none;animation:__ho_r .55s ease-out forwards}
    @keyframes __ho_r{to{transform:scale(3.4);opacity:0}}\`;
  const c = document.createElement('div');
  c.id = '__ho_c';
  c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M3 2l7 19 2.5-7.5L20 11z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.documentElement.append(s, c);
  window.__ho = {
    at(x, y, jump) { if (jump) { c.style.transition = 'none'; } c.style.left = x + 'px'; c.style.top = y + 'px'; if (jump) { c.offsetWidth; c.style.transition = ''; } },
    ring(x, y) { const r = document.createElement('div'); r.className = '__ho_r'; r.style.left = x + 'px'; r.style.top = y + 'px'; document.documentElement.append(r); setTimeout(() => r.remove(), 700); },
  };
})();`;
  const html = (v) => `<!doctype html><html lang="${escapeHtml(v.lang)}"${isRtl(v.lang) ? ' dir="rtl"' : ''}><meta charset="utf-8">`;
  const card = (v, big, small, foot = '') => `${html(v)}<style>
  body{margin:0;height:100vh;background:#F2F3EE;color:#121813;font-family:"Funnel Display","Segoe UI",system-ui,sans-serif;display:flex;flex-direction:column}
  .a{height:28px;background:${brand.primary}}
  main{flex:1;display:flex;flex-direction:column;justify-content:center;padding:0 90px 60px}
  h1{font-size:${big.length > 45 ? 60 : 76}px;line-height:1.05;letter-spacing:-.035em;font-weight:600;margin:0;max-width:${big.length > 45 ? 20 : 15}ch}p{font-size:28px;margin:22px 0 0;opacity:.8}img{max-height:56px;max-width:300px;align-self:flex-start;margin-bottom:34px;background:${brand.primary};padding:12px 18px}footer{padding:0 90px 40px;font-size:20px;opacity:.7}
  </style><div class="a"></div><main>${logo ? `<img src="${logo}">` : ''}<h1>${escapeHtml(big)}</h1>${small ? `<p>${escapeHtml(small)}</p>` : ''}</main>${foot ? `<footer>${escapeHtml(foot)}</footer>` : ''}`;
  const bubble = (v, text) => `${html(v)}<style>body{margin:0;background:transparent}p{position:fixed;left:50%;bottom:30px;transform:translateX(-50%);width:max-content;max-width:78%;box-sizing:border-box;margin:0;background:${brand.primary};color:${inkOn(brand.primary)};font:600 24px/1.35 "Funnel Sans","Segoe UI",system-ui,sans-serif;padding:10px 22px;text-align:center}</style><p>${escapeHtml(text)}</p>`;

  // ---------- Film the site once ----------
  // The scale flag is what makes the frames 1920x1080. "chromium" is the full browser, which gives smoother
  // video than Playwright's small headless build; fall back to that one if it's all there is.
  const launch = { headless: !headed, args: [`--force-device-scale-factor=${SCALE}`, '--hide-scrollbars'] };
  const browser = await chromium.launch({ ...launch, channel: 'chromium' }).catch(() => chromium.launch(launch));
  let failed = null;
  const frames = []; // { file, t }
  const marks = [];  // when each step began
  const shots = [];  // { t, step }: the moment that shows each step best
  let endAt = 0;
  try {
    // Title cards, end cards and drawn captions, one set for each video.
    const paint = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: SCALE });
    for (const [n, v] of versions.entries()) {
      const by = brand.studio;
      await paint.setContent(card(v, v.title, by ? `${v.words.by} ${by}` : ''));
      await paint.screenshot({ path: path.join(tmp, `title${n}.jpg`), quality: 95 });
      await paint.setContent(card(v, v.words.done, by ? `${v.words.from} ${by}` : '', [v.speech?.notice && v.words.voice, credit && `${v.words.made} Client Handover Hub`].filter(Boolean).join('  ')));
      await paint.screenshot({ path: path.join(tmp, `end${n}.jpg`), quality: 95 });
      v.burn = burn || !v.speech;
      if (!v.burn) continue;
      for (const [i, text] of v.captions.entries()) {
        if (!text) continue;
        await paint.setContent(bubble(v, text));
        await paint.screenshot({ path: path.join(tmp, `cap${n}-${i}.png`), omitBackground: true });
      }
    }
    await paint.close();

    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: SCALE, ...sessionOf(root) });
    // Blurred from the first frame, before the page draws itself.
    if (blur.length) {
      await context.addInitScript((css) => {
        const add = () => { const s = document.createElement('style'); s.textContent = css; document.documentElement.append(s); };
        if (document.documentElement) add();
        else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); add(); } }).observe(document, { childList: true });
      }, `${blur.join(',')}{filter:blur(9px)!important}`);
    }
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const now = () => Date.now();
    const writes = [];
    cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const file = path.join(tmp, `f${String(frames.length).padStart(6, '0')}.jpg`);
      frames.push({ file, t: metadata.timestamp ? metadata.timestamp * 1000 : now() });
      writes.push(fs.promises.writeFile(file, Buffer.from(data, 'base64')));
      cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });

    const pause = (ms) => page.waitForTimeout(Math.max(0, Math.round(ms)));
    let mouse = { x: width * 0.62, y: height * 0.55 };
    let aimed = 0; // when the pointer reached the button, just before the click
    const draw = async () => {
      await page.evaluate(OVERLAY);
      await page.evaluate((m) => window.__ho.at(m.x, m.y, true), mouse);
    };
    page.on('load', () => { if (!page.url().startsWith('about:')) draw().catch(() => {}); });
    const point = async (loc, atEnd = false) => {
      await loc.waitFor({ state: 'visible', timeout: 10000 });
      await loc.scrollIntoViewIfNeeded();
      const box = await loc.boundingBox();
      if (!box) throw new Error('it has no position on screen');
      // Fields: point at the right end, so the pointer doesn't cover what gets typed.
      mouse = { x: atEnd ? box.x + box.width - 26 : box.x + Math.min(box.width / 2, 90), y: box.y + box.height / 2 };
      await page.evaluate((m) => window.__ho.at(m.x, m.y), mouse);
      await pause(760);
    };
    const click = async (loc, atEnd = false) => {
      await point(loc, atEnd);
      aimed = now() - 60; // before the ring, which hides the words under it
      await page.evaluate((m) => window.__ho.ring(m.x, m.y), mouse);
      await pause(140);
      await loc.click({ timeout: 10000 });
      await page.waitForLoadState('load');
      await draw();
    };

    // Load the site once off camera, so the recording doesn't show it warming up.
    await page.goto(spec.start_url, { waitUntil: 'load', timeout: 45000 });
    await pause(800);
    await page.goto(spec.start_url, { waitUntil: 'load', timeout: 45000 });
    await draw();
    await pause(200);
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: width * SCALE, maxHeight: height * SCALE, everyNthFrame: 1 });
    await pause(500);

    for (const [i, step] of spec.steps.entries()) {
      const began = now();
      marks.push(began);
      // Every language gets the time its own sentence needs.
      const hold = Math.max(...versions.map((v) => spokenMs(v, v.captions[i])));
      try {
        const loc = step.selector ? locate(page, step.selector) : null;
        switch (step.action) {
          case 'wait': break;
          case 'goto': await page.goto(step.url, { waitUntil: 'load', timeout: 45000 }); await draw(); break;
          case 'click': await click(loc); break;
          case 'hover': await point(loc); await loc.hover({ timeout: 10000 }); break;
          case 'type':
            await click(loc, true);
            if (step.clear !== false) { await loc.press('ControlOrMeta+a'); await pause(200); }
            await loc.pressSequentially(String(step.text ?? ''), { delay: 65 });
            break;
          case 'press': await page.keyboard.press(step.key); break;
          case 'scroll': await page.evaluate((y) => window.scrollBy({ top: y, behavior: 'smooth' }), Number(step.y ?? 400)); break;
          default: throw new Error(`"${step.action}" isn't an action this recorder knows`);
        }
      } catch (e) {
        failed = `Step ${i + 1} (${step.action} ${step.selector || step.url || ''}): ${e.message.split('\n')[0]}`;
        break;
      }
      // Move on when the action is done and the sentence is finished, with a short breath.
      await pause(Math.max(step.ms ?? 550, began + hold + 350 - now()));
      if (versions[0].captions[i]) shots.push({ t: step.action === 'click' ? aimed : now() - 120, step: i });
    }
    if (!failed) await pause(500);
    endAt = now();
    await cdp.send('Page.stopScreencast');
    await Promise.all(writes);
  } catch (e) {
    failed = e.message.split('\n')[0];
  } finally {
    await browser.close();
  }
  if (failed || !frames.length) {
    cleanUp();
    die(`${spec.key} was not recorded. ${failed || 'No frames arrived.'}\n  Fix the step and run it again.`);
  }

  // ---------- Put each video together ----------
  const run = (args) => {
    const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', ...args], { cwd: tmp, encoding: 'utf8' });
    if (r.status !== 0) { cleanUp(); die(`ffmpeg failed: ${r.stderr || r.error}`); }
  };
  const start = frames[0].t;
  const stamp = (ms) => new Date(Math.max(0, ms)).toISOString().slice(11, 23);
  const listFile = path.join(outDir, 'videos.json');
  for (const [n, v] of versions.entries()) {
    const titleMs = Math.max(1900, 350 + spokenMs(v, v.title) + 500);
    const endMs = v.speech?.notice ? 2800 : 1900;
    const at = (t) => titleMs + t - start; // from the clock to this video's own time
    const total = (at(endAt) + endMs) / 1000;
    const line = (file, ms) => `file '${file}'\nduration ${(Math.max(1, ms) / 1000).toFixed(4)}`;
    const list = [line(`title${n}.jpg`, titleMs), ...frames.map((f, i) => line(path.basename(f.file), (frames[i + 1]?.t ?? endAt) - f.t)), line(`end${n}.jpg`, endMs), `file 'end${n}.jpg'`];
    fs.writeFileSync(path.join(tmp, `frames${n}.txt`), list.join('\n'));

    const cues = [{ t: 350, end: 350 + spokenMs(v, v.title), text: v.title }, ...v.captions.map((text, i) => ({ t: at(marks[i]), end: at(marks[i]) + spokenMs(v, text), text, step: i })).filter((c) => c.text)];
    cues.forEach((c, i) => { c.until = Math.min(cues[i + 1]?.t ?? at(endAt), c.end + 500); });
    const vttFile = path.join(outDir, `${v.key}.vtt`);
    const input = ['-f', 'concat', '-safe', '0', '-i', `frames${n}.txt`];
    let inputs = 1;
    const out = [];
    const size = `${Math.round((width * SCALE) / 2) * 2}:${Math.round((height * SCALE) / 2) * 2}`;
    const chain = [`[0:v]fps=30,scale=${size}:out_range=tv,format=yuv420p[p0]`];
    let last = 'p0';
    if (v.burn) {
      for (const c of cues.filter((x) => x.step !== undefined)) {
        // A drawn caption stays until the next one, so there's time to read it.
        const until = cues[cues.indexOf(c) + 1]?.t ?? at(endAt);
        input.push('-i', `cap${n}-${c.step}.png`);
        chain.push(`[${last}][${inputs}:v]overlay=0:0:enable='between(t,${(c.t / 1000).toFixed(3)},${(until / 1000).toFixed(3)})'[p${inputs}]`);
        last = `p${inputs++}`;
      }
      fs.rmSync(vttFile, { force: true }); // the words are in the picture: a second set on top would cover them
    }
    out.push('-filter_complex', chain.join(';'), '-map', `[${last}]`);
    if (v.speech) {
      const { rate, clips } = v.speech;
      const mix = new Float32Array(Math.ceil((total + 0.2) * rate));
      for (const c of cues) {
        const clip = clips.get(c.text);
        const from = Math.max(0, Math.round((c.t / 1000) * rate));
        if (clip) for (let i = 0; i < clip.length && from + i < mix.length; i++) mix[from + i] += clip[i];
      }
      const wav = Buffer.alloc(44 + mix.length * 2);
      wav.write('RIFF', 0); wav.writeUInt32LE(36 + mix.length * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
      wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(mix.length * 2, 40);
      mix.forEach((x, i) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), 44 + i * 2));
      fs.writeFileSync(path.join(tmp, `voice${n}.wav`), wav);
      input.push('-i', `voice${n}.wav`);
      out.push('-map', `${inputs++}:a`, '-c:a', 'aac', '-b:a', '128k', '-ar', '48000');
    }
    if (!v.burn) {
      fs.writeFileSync(vttFile, 'WEBVTT\n\n' + cues.map((c, i) => `${i + 1}\n${stamp(c.t)} --> ${stamp(c.until)}\n${c.text}\n`).join('\n'));
      input.push('-i', vttFile);
      out.push('-map', `${inputs++}:s`, '-c:s', 'mov_text', '-metadata:s:s:0', `language=${threeLetters(v.lang)}`);
    }
    const mp4 = path.join(outDir, `${v.key}.mp4`);
    run([...input, ...out, '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-movflags', '+faststart', '-t', total.toFixed(2), mp4]);
    fs.copyFileSync(path.join(tmp, `title${n}.jpg`), path.join(outDir, `${v.key}.jpg`));
    for (const f of fs.readdirSync(outDir)) if (f.startsWith(`${v.key}-`) && /^\d+\.jpg$/.test(f.slice(v.key.length + 1))) fs.rmSync(path.join(outDir, f)); // pictures from last time
    if (pictures) shots.forEach((s, i) => run(['-ss', (at(s.t) / 1000).toFixed(2), '-i', mp4, '-frames:v', '1', '-vf', 'scale=1200:-2', '-q:v', '4', path.join(outDir, `${v.key}-${i + 1}.jpg`)]));

    const duration = `${Math.floor(total / 60)}:${String(Math.floor(total) % 60).padStart(2, '0')}`;
    const recorded = fs.existsSync(listFile) ? readJson(listFile) : {}; // read now: another recording may have added its own
    recorded[v.key] = { title: v.title, description: v.description || '', duration, ...(pictures && { shots: shots.map((s) => v.captions[s.step]) }), ...(v.other && { language: v.lang }) };
    fs.writeFileSync(listFile, `${JSON.stringify(recorded, null, 2)}\n`);
    console.log(`✓ ${path.relative(process.cwd(), mp4)}  ${duration}  ${v.speech ? 'with voice' : 'no voice, captions in the picture'}, ${(fs.statSync(mp4).size / 1048576).toFixed(1)} MB`);
  }
  cleanUp();
}

const threeLetters = (code) => ({ en: 'eng', am: 'amh', es: 'spa', fr: 'fra', de: 'deu', it: 'ita', pt: 'por', nl: 'nld', pl: 'pol', ko: 'kor', ja: 'jpn', ar: 'ara', bg: 'bul', cs: 'ces', da: 'dan', el: 'ell', et: 'est', fi: 'fin', hi: 'hin', hr: 'hrv', hu: 'hun', id: 'ind', lt: 'lit', lv: 'lav', ro: 'ron', ru: 'rus', sk: 'slk', sl: 'slv', sv: 'swe', tr: 'tur', uk: 'ukr', vi: 'vie' }[String(code).toLowerCase().split('-')[0]] || 'und');
