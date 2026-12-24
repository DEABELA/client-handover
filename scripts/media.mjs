// Finds the browser and ffmpeg for recording. Nothing here is needed for the documents.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { die } from './lib.mjs';

/** Loads a package from the project you're in, then from next to this script. */
export async function loadPackage(name) {
  for (const base of [process.cwd(), import.meta.dirname]) {
    try {
      const mod = await import(pathToFileURL(createRequire(path.join(base, 'package.json')).resolve(name)).href);
      return mod.default && Object.keys(mod).length === 1 ? mod.default : { ...mod.default, ...mod };
    } catch (e) {
      if (!['MODULE_NOT_FOUND', 'ERR_MODULE_NOT_FOUND', 'ERR_PACKAGE_PATH_NOT_EXPORTED'].includes(e.code)) throw e;
    }
  }
  return null;
}

export async function loadChromium() {
  const pw = await loadPackage('playwright');
  if (!pw?.chromium) die('Playwright is not installed. Ask first, then run: npm i -D playwright && npx playwright install chromium');
  return pw.chromium;
}

export function findFfmpeg() {
  const tries = [process.env.FFMPEG_PATH, 'ffmpeg'];
  try {
    tries.push(createRequire(path.join(process.cwd(), 'package.json'))('ffmpeg-static'));
  } catch { /* not installed */ }
  return tries.find((t) => t && spawnSync(t, ['-version']).status === 0) || null;
}

/** A log-in saved with `inspect.mjs --login`. */
export const sessionFile = (dir) => path.join(dir, '.session.json');
export const sessionOf = (dir) => (fs.existsSync(sessionFile(dir)) ? { storageState: sessionFile(dir) } : {});

/** Turns "role=button[name='Save']", "label=Price", "text=...", "placeholder=...", "testid=..." or CSS into a locator. */
export function locate(page, sel) {
  const rules = [
    [/^role=(\w+)(?:\[name=['"](.+)['"]\])?$/, (m) => page.getByRole(m[1], m[2] ? { name: m[2] } : {})],
    [/^text=(.+)$/, (m) => page.getByText(m[1])],
    [/^label=(.+)$/, (m) => page.getByLabel(m[1])],
    [/^placeholder=(.+)$/, (m) => page.getByPlaceholder(m[1])],
    [/^testid=(.+)$/, (m) => page.getByTestId(m[1])],
  ];
  for (const [re, make] of rules) {
    const m = sel.match(re);
    if (m) return make(m).first();
  }
  return page.locator(sel).first();
}
