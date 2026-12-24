#!/usr/bin/env node
// Lists what can be clicked and typed on a page, as selectors ready for a walkthrough.
//
//   node inspect.mjs <url> [--click "role=link[name='Menu']"]...   click through first, then list
//   node inspect.mjs <url> --login                                 opens a window: log in yourself, then close it
//
// The saved log-in (handover/.session.json) works like a password. Keep it out of git and delete it when you're done.

import fs from 'node:fs';
import path from 'node:path';
import { die } from './lib.mjs';
import { loadChromium, locate, sessionFile, sessionOf } from './media.mjs';

const args = process.argv.slice(2);
const url = args.find((a) => /^https?:/.test(a)) || die('Usage: node inspect.mjs <url> [--click <selector>] [--login]');
const clicks = args.flatMap((a, i) => (a === '--click' ? [args[i + 1]] : []));
const dir = path.resolve('handover');
const chromium = await loadChromium();

if (args.includes('--login')) {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext(sessionOf(dir));
  const page = await context.newPage();
  await page.goto(url);
  console.log('Log in in the window that opened, then close that window.');
  let state = await context.storageState();
  // Saved while the window is open: once it closes, there's nothing left to read.
  while (!page.isClosed() && browser.isConnected()) {
    state = await context.storageState().catch(() => state);
    await new Promise((r) => setTimeout(r, 700));
  }
  await browser.close().catch(() => {});
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(sessionFile(dir), JSON.stringify(state), { mode: 0o600 });
  const ignore = path.join(dir, '.gitignore');
  const lines = fs.existsSync(ignore) ? fs.readFileSync(ignore, 'utf8') : '';
  if (!/^\.session\.json$/m.test(lines)) fs.writeFileSync(ignore, `${lines}${lines && !lines.endsWith('\n') ? '\n' : ''}.session.json\n`);
  console.log(`✓ Log-in saved for recording (${state.cookies.length} cookies). Delete handover/.session.json when you're done.`);
} else {
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, ...sessionOf(dir) })).newPage();
    await page.goto(url, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(800);
    for (const c of clicks) {
      await locate(page, c).click({ timeout: 8000 }).catch((e) => die(`Couldn't click ${c}: ${e.message.split('\n')[0]}`));
      await page.waitForLoadState('load');
      await page.waitForTimeout(600);
    }
    const tree = await page.locator('body').ariaSnapshot();
    const seen = new Map();
    for (const m of tree.matchAll(/^\s*- '?(link|button|textbox|checkbox|radio|combobox|switch|tab|menuitem|spinbutton|searchbox|slider|heading) "((?:[^"\\]|\\.)+)"/gm)) {
      const key = `role=${m[1]}[name='${m[2].replace(/\\"/g, '"')}']`;
      seen.set(key, (seen.get(key) || 0) + 1);
    }
    const all = [...seen];
    console.log(`${await page.title()}  ${page.url()}\n${all.slice(0, 80).map(([k, n]) => k + (n > 1 ? `   (${n} of these, the first is used)` : '')).join('\n') || 'Nothing with a name to click. Use CSS selectors.'}${all.length > 80 ? `\n…and ${all.length - 80} more` : ''}`);
  } finally {
    await browser.close();
  }
}
