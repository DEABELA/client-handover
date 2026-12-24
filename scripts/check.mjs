#!/usr/bin/env node
// Looks at the finished site the way a visitor would and lists what to fix before it's handed over:
// broken links, missing titles, leftover sample text, pages hidden from Google, plain-http parts, heavy photos.
//
//   node check.mjs https://their-site.com [--pages 40]
//
// It only opens pages and links. It never sends a form, and it skips links that log out, delete or buy.

import tls from 'node:tls';
import { die, parseArgs } from './lib.mjs';

const { flags, rest } = parseArgs(process.argv.slice(2), ['--pages']);
if (!rest[0]) die('Usage: node check.mjs https://their-site.com');
const start = new URL(/^https?:/.test(rest[0]) ? rest[0] : `https://${rest[0]}`);
const limit = Math.min(200, Math.max(1, Number(flags.pages) || 40));
const local = /^(localhost|127\.|\[::1\])/.test(start.hostname);
const RISKY = /log-?out|sign-?out|delete|remove|unsubscribe|add-to-cart|[?&](action|add|remove)=/i;

async function get(url, method = 'GET', follow = true) {
  try {
    const res = await fetch(url, { method, redirect: follow ? 'follow' : 'manual', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; client-handover-check)', Accept: 'text/html,*/*' } });
    const html = method === 'GET' && /html/.test(res.headers.get('content-type') || '') ? await res.text() : '';
    if (!html) await res.body?.cancel();
    return { status: res.status, url: res.url || String(url), html, headers: res.headers };
  } catch (e) {
    return { status: 0, url: String(url), html: '', headers: new Headers(), error: e.name === 'TimeoutError' ? 'no answer in 15 seconds' : e.cause?.code || e.message };
  }
}
/** Runs a few at a time, so a small server isn't flooded. */
async function each(list, work, size = 6) {
  const queue = [...list];
  await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await work(queue.shift()); }));
}

const found = new Map(); // problem -> places
const problem = (what, where = '') => found.set(what, [...(found.get(what) || []), where].filter(Boolean));
const good = [];
const unsure = [];
const show = (u) => { try { const x = new URL(u); return x.origin === site ? x.pathname + x.search : u; } catch { return u; } };
const text = (html) => html.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? (m[2] ?? m[3] ?? m[4]).replace(/&amp;/g, '&') : null; };
const meta = (html, name) => (html.match(/<meta\b[^>]*>/gi) || []).filter((t) => (attr(t, 'name') || attr(t, 'property') || '').toLowerCase() === name).map((t) => attr(t, 'content') || '')[0];

const home = await get(start);
if (home.status !== 200 || !home.html) die(`${start.href} didn't open: ${home.error || `it answered ${home.status}`}.`);
const site = new URL(home.url).origin;

// ---------- Every page ----------
const seen = new Set([new URL(home.url).href]);
const queue = [home];
const pages = [];
const links = new Map();  // address -> the first page it's on
const images = new Map();
const contacts = new Set();
const titles = new Map();
while (queue.length && pages.length < limit) {
  const batch = queue.splice(0, Math.min(6, limit - pages.length));
  await each(batch, async (item) => {
    const page = item.html ? item : await get(item.url);
    if (page.status !== 200 || !page.html || new URL(page.url).origin !== site) return;
    const here = show(page.url);
    if (pages.some((p) => p.url === page.url)) return;
    pages.push(page);
    // Comments and scripts can hold old links that nobody sees.
    const html = page.html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (m) => m.slice(0, m.indexOf('>') + 1));
    const title = text((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
    if (!title) problem('No page title', here);
    else if (/^(vite( \+ .*| app)?|react app|create next app|next\.js|untitled|document|home page|my (site|app|website)|just another wordpress site)$/i.test(title)) problem('Page title is still the starter one', `${here} ("${title}")`);
    else titles.set(title, new Set([...(titles.get(title) || []), new URL(page.url).pathname]));
    if (!meta(html, 'description')) problem('No description for Google', here);
    if (!/<h1[\s>]/i.test(html)) problem('No main heading (h1)', here);
    if (!meta(html, 'viewport')) problem('Not set up for phones (no viewport tag)', here);
    if (!/<html\b[^>]*\slang=/i.test(html)) problem('Page language isn\'t set (html lang)', here);
    if (/noindex/i.test(meta(html, 'robots') || '') || /noindex/i.test(page.headers.get('x-robots-tag') || '')) problem('Hidden from Google (noindex). Left on from testing?', here);
    const words = text(html);
    const sample = words.match(/lorem ipsum|your (company|business) name|\bTODO\b|coming soon|placeholder text|555-0\d{3}/i);
    if (sample) problem('Sample or unfinished text', `${here} ("${sample[0]}")`);
    for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
      const src = attr(tag, 'src');
      if (attr(tag, 'alt') === null && attr(tag, 'aria-hidden') !== 'true') problem('Pictures without a description (alt)', here);
      if (src && !src.startsWith('data:')) try { const u = new URL(src, page.url).href; if (!images.has(u)) images.set(u, here); } catch { problem('Broken picture address', `${here}: ${src}`); }
    }
    if (page.url.startsWith('https:')) for (const tag of html.match(/<(img|script|iframe|video|audio|source|link)\b[^>]*>/gi) || []) {
      const src = attr(tag, 'src') || (/stylesheet/i.test(tag) ? attr(tag, 'href') : '');
      if (src?.startsWith('http://')) problem('Loaded without https, so browsers may block it', `${here}: ${src}`);
    }
    for (const tag of html.match(/<a\b[^>]*>/gi) || []) {
      const href = (attr(tag, 'href') || '').trim();
      if (href === '#' && !/\s(role|onclick|data-|aria-controls)/i.test(tag)) problem('Links that go nowhere (#)', here);
      const contact = href.match(/^(mailto|tel):([^?]+)/i);
      if (contact) { try { contacts.add(decodeURIComponent(contact[2])); } catch { contacts.add(contact[2]); } continue; }
      let to;
      try { to = new URL(href, page.url); } catch { continue; }
      if (!/^https?:$/.test(to.protocol) || !href || RISKY.test(to.href)) continue;
      to.hash = '';
      if (/^(localhost|127\.0\.0\.1)$/.test(to.hostname) && !local) { problem('Links to your own computer (localhost)', `${here}: ${to.href}`); continue; }
      if (!links.has(to.href)) links.set(to.href, here);
      if (to.origin === site && !seen.has(to.href) && !/\.(pdf|zip|jpe?g|png|webp|gif|svg|mp4|docx?|xlsx?)$/i.test(to.pathname)) { seen.add(to.href); queue.push({ url: to.href }); }
    }
  });
}
for (const [title, where] of titles) if (where.size > 1) problem('Same title on several pages', `"${title}" on ${[...where].slice(0, 4).join(', ')}`);

// ---------- Links and pictures ----------
const opened = new Set(pages.map((p) => p.url));
const targets = [...links].filter(([u]) => !opened.has(u)).slice(0, 300);
await each(targets, async ([u, where]) => {
  let r = await get(u, 'HEAD');
  if (r.status === 0 || r.status >= 400) r = await get(u); // some servers only answer a real visit
  if ([404, 410].includes(r.status) || r.status >= 500 || r.error === 'ENOTFOUND') problem('Broken links', `${show(u)} on ${where} (${r.error === 'ENOTFOUND' ? 'no such site' : r.status})`);
  else if (r.status === 0 || r.status >= 400) unsure.push(show(u));
});
await each([...images].slice(0, 200), async ([u, where]) => {
  const r = await get(u, 'HEAD');
  if ([404, 410].includes(r.status)) problem('Missing pictures', `${show(u)} on ${where}`);
  const mb = Number(r.headers.get('content-length')) / 1048576;
  if (mb > 0.7) problem('Heavy pictures that slow phones down', `${show(u)} (${mb.toFixed(1)} MB)`);
});

// ---------- The whole site ----------
const lost = await get(`${site}/this-page-does-not-exist-${Date.now()}`);
if (lost.status === 200) problem('A wrong address shows a normal page instead of "not found" (404)');
else if (lost.status === 404) good.push('wrong addresses show a 404 page');
if (!meta(home.html, 'og:image')) problem('No picture when the home page is shared (og:image)');
if (!/<link\b[^>]*rel=["']?[^"'>]*icon/i.test(home.html) && (await get(`${site}/favicon.ico`, 'HEAD')).status !== 200) problem('No icon for the browser tab (favicon)');
const robots = await get(`${site}/robots.txt`, 'HEAD').then((r) => (r.status === 200 ? fetch(`${site}/robots.txt`).then((x) => x.text()).catch(() => '') : ''));
if (/user-agent:\s*\*\s*(?:\r?\n(?!\s*user-agent).*)*?\r?\n\s*disallow:\s*\/\s*(\r?\n|$)/i.test(robots)) problem('robots.txt tells Google to skip the whole site');
if (pages.length > 5 && !/^\s*sitemap:/im.test(robots) && (await get(`${site}/sitemap.xml`, 'HEAD')).status !== 200) problem('No sitemap.xml');
for (const secret of ['/.env', '/.git/HEAD']) {
  const r = await get(site + secret, 'HEAD', false);
  if (r.status === 200 && !/html/.test(r.headers.get('content-type') || '')) problem(`Anyone can download ${secret}. Block it today and change the keys inside`);
}
if (!local) {
  const { hostname } = new URL(site);
  if (!site.startsWith('https:')) problem('The site opens without https');
  else {
    const plain = await get(`http://${hostname}/`, 'HEAD');
    if (plain.status && !plain.url.startsWith('https:')) problem('http:// doesn\'t move visitors to https://');
    else if (plain.status) good.push('https everywhere');
    const days = await new Promise((done) => {
      const s = tls.connect({ host: hostname, port: 443, servername: hostname, timeout: 8000 }, () => { done(Math.round((new Date(s.getPeerCertificate().valid_to) - Date.now()) / 864e5)); s.end(); });
      s.on('error', () => done(null)); s.on('timeout', () => { s.destroy(); done(null); });
    });
    if (days !== null && days < 14) problem(`The https certificate ends in ${days} days`);
  }
  const other = hostname.startsWith('www.') ? hostname.slice(4) : hostname.split('.').length === 2 ? `www.${hostname}` : '';
  if (other) {
    const r = await get(`https://${other}/`, 'HEAD');
    if (!r.status) problem(`${other} doesn't open`);
    else if (new URL(r.url).origin !== site) problem(`${other} and ${hostname} both show a site. Send one to the other`);
    else good.push(`${other} leads to ${hostname}`);
  }
}

// ---------- Report ----------
if (![...found.keys()].some((k) => /Broken links/.test(k))) good.push('no broken links');
console.log(`Checked ${pages.length} page${pages.length === 1 ? '' : 's'}${queue.length ? ` (stopped at ${limit}, use --pages for more)` : ''}, ${targets.length} other link${targets.length === 1 ? '' : 's'} and ${images.size} picture${images.size === 1 ? '' : 's'} on ${site}`);
if (good.length) console.log(`✓ ${good.join(', ')}`);
for (const [what, where] of found) {
  const list = [...new Set(where.map((w) => (/^\/\S*$/.test(w) ? w.replace(/\?.*/, '') : w)))]; // /shop?a=1 and /shop?a=2 are one page here
  console.log(`! ${what}${list.length ? `: ${list.slice(0, 5).join('; ')}${list.length > 5 ? ` and ${list.length - 5} more` : ''}` : ''}`);
}
if (!found.size) console.log('✓ Nothing to fix.');
if (contacts.size) console.log(`? Ask the client if these are right: ${[...contacts].slice(0, 10).join(', ')}`);
if (unsure.length) console.log(`? Couldn't tell if these work, open them yourself: ${unsure.slice(0, 5).join(', ')}${unsure.length > 5 ? ` and ${unsure.length - 5} more` : ''}`);
if (pages.length === 1 && text(home.html).length < 300) console.log('? This site draws its pages with JavaScript, so most of it wasn\'t checked. Open each page yourself.');
console.log('Not checked here: forms, payments, email, and how it looks on a phone.');
