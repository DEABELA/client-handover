#!/usr/bin/env node
// Makes a PDF next to every page that build.mjs made.
//
//   node pdf.mjs [handover]

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { die } from './lib.mjs';
import { loadChromium } from './media.mjs';

const dir = path.resolve(process.argv[2] || 'handover');

const pages = ['send', 'private'].flatMap((d) => (fs.existsSync(path.join(dir, d)) ? fs.readdirSync(path.join(dir, d), { recursive: true }).map(String).filter((f) => f.endsWith('.html') && path.basename(f) !== 'index.html').map((f) => path.join(dir, d, f)) : []));
if (!pages.length) die('Run build.mjs first.');
const browser = await (await loadChromium()).launch();
try {
  const page = await browser.newPage();
  for (const file of pages) {
    await page.goto(pathToFileURL(file).href);
    // Open the step pictures and wait for them, or they'd be left out.
    await page.evaluate(() => document.querySelector('nav.la')?.remove()); // links to other files don't work from a PDF
    await page.evaluate(() => Promise.all([...document.querySelectorAll('.shots')].flatMap((d) => { d.open = true; return [...d.querySelectorAll('img')]; }).map((img) => { img.loading = 'eager'; return img.decode().catch(() => {}); })));
    const pdf = file.replace(/\.html$/, '.pdf');
    await page.pdf({ path: pdf, format: 'A4', printBackground: true, margin: { top: '0', bottom: '14mm', left: '16mm', right: '16mm' } });
    console.log(`✓ ${path.relative(process.cwd(), pdf).replace(/\\/g, '/')}`);
  }
} finally {
  await browser.close();
}
