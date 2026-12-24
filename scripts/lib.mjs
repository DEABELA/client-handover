// Shared helpers for the handover scripts. Plain Node 20.11+, nothing to install.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// Stops by throwing instead of process.exit(): on Windows, Node can crash if it exits right after a request.
class Stop extends Error {}
process.on('uncaughtException', (e) => {
  console.error(e instanceof Stop ? `\n✗ ${e.message}` : e);
  process.exitCode = 1;
});

export function die(msg) {
  throw new Stop(msg);
}

/** Splits argv into flags and plain values. `withValue` lists the flags that take a value. */
export function parseArgs(argv, withValue = []) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) rest.push(a);
    else if (withValue.includes(a)) flags[a.slice(2)] = argv[++i];
    else flags[a.slice(2)] = true;
  }
  return { flags, rest };
}

export function readJson(file) {
  if (!fs.existsSync(file)) die(`Can't find ${file}`);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    die(`${file} isn't valid JSON: ${e.message}`);
  }
}

export const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60);

/**
 * Reads one document:  # Title, an intro, then "## Section" blocks. A line like
 *   <!-- watch: src/admin/hours, src/lib/*.ts; video: change-hours; area: Opening times -->
 * under a heading says which files the steps depend on, which video belongs to them, and which part of the client's page they go in.
 * "keep: yes" marks the list of things the client shouldn't change, when the heading isn't "Please don't change".
 */
export function parseDoc(name, text) {
  const doc = { name, title: '', intro: '', sections: [], text };
  let section = null;
  let fenced = false;
  text.split(/\r?\n/).forEach((line, i) => {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const meta = !fenced && section && line.match(/^\s*<!--\s*((?:watch|video|area|keep)\s*:.*?)\s*-->\s*$/);
    if (!fenced && /^# /.test(line) && !doc.title) doc.title = line.slice(2).trim();
    else if (!fenced && /^## /.test(line)) doc.sections.push(section = { title: line.slice(3).trim(), body: '', watch: [], video: '', area: '', keep: /^please don.t change$/i.test(line.slice(3).trim()), line: i + 1 });
    else if (meta) {
      for (const part of meta[1].split(';')) {
        const [, key, value] = part.match(/^\s*(\w+)\s*:\s*(.*?)\s*$/) || [];
        if (key === 'watch') section.watch = value.split(',').map((p) => p.trim()).filter(Boolean);
        if (key === 'video') section.video = value;
        if (key === 'area') section.area = value;
        if (key === 'keep') section.keep = !/^no$/i.test(value);
      }
    } else if (section) section.body += `${line}\n`;
    else doc.intro += `${line}\n`;
  });
  doc.intro = doc.intro.trim();
  doc.sections.forEach((s) => { s.body = s.body.trim(); });
  return doc;
}

const readDocs = (docsDir) => (fs.existsSync(docsDir) ? fs.readdirSync(docsDir).filter((f) => f.endsWith('.md')).sort() : [])
  .map((f) => parseDoc(f.slice(0, -3), fs.readFileSync(path.join(docsDir, f), 'utf8')));

/** The languages besides the main one: "languages": ["es", "fr"] in handover.json. Their documents are in docs/es and docs/fr. */
export function extraLanguages(info) {
  const main = String(info.language || 'en').toLowerCase();
  const list = [...new Set([].concat(info.languages || []).map((l) => String(l).trim().toLowerCase()))].filter((l) => l && l !== main);
  const odd = list.find((l) => !/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/.test(l));
  if (odd) die(`"${odd}" in handover.json isn't a language code. Use codes like "es", "fr" or "pt-br".`);
  if (list.length && !fs.existsSync(path.join(import.meta.dirname, '..', 'start.mjs'))) {
    die(`More than one language for a client is part of Client Handover Pro: ${HUB}/index.php#skills
The free skill writes in one language, any language. Put it in "language" in handover.json and take "languages" out.`);
  }
  return list;
}
/** A video's name in one of those languages. */
export const inLanguage = (key, lang) => `${key}--${lang}`;

/** Loads handover.json, every docs/*.md and the list of recorded videos. */
export function loadHandover(dir = 'handover') {
  dir = path.resolve(dir);
  const info = readJson(path.join(dir, 'handover.json'));
  if (!info.client_name) die('handover.json needs "client_name".');
  const docs = readDocs(path.join(dir, 'docs'));
  const languages = extraLanguages(info).map((code) => ({ code, docs: readDocs(path.join(dir, 'docs', code)) }));
  const list = path.join(dir, 'videos', 'videos.json');
  return { dir, info, docs, languages, brand: brandOf(info), videos: fs.existsSync(list) ? readJson(list) : {} };
}

const color = (c, fallback) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : fallback);
export function brandOf(info) {
  const b = info?.brand || {};
  return { studio: b.studio || '', primary: color(b.primary, '#121813'), accent: color(b.accent, '#38BDF8'), logo: b.logo || '', credit: b.made_with !== false };
}

/** Black or white text, whichever reads better on this color. */
export function inkOn(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#121813' : '#FFFFFF';
}

export const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function dataUri(file) {
  if (!file || !fs.existsSync(file)) return '';
  const type = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }[path.extname(file).toLowerCase()];
  return type ? `data:${type};base64,${fs.readFileSync(file).toString('base64')}` : '';
}

// ---------- The project's files ----------

const SKIP = /(^|\/)(node_modules|vendor|\.git|\.next|\.nuxt|\.svelte-kit|\.astro|dist|build|out|coverage|\.venv|venv|__pycache__|\.turbo|\.vercel|handover|\.claude|\.agents|\.codex|wp-includes|wp-admin)(\/|$)/;

/** Every file of the project itself, without installed packages and build output. Paths start at `root`. */
export function projectFiles(root, dir = '', found = []) {
  for (const f of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const p = dir ? `${dir}/${f.name}` : f.name;
    if (found.length >= 8000) break;
    if (SKIP.test(p) || f.isSymbolicLink()) continue;
    if (f.isDirectory()) projectFiles(root, p, found);
    else found.push(p);
  }
  return found;
}

/** The pages of the site, as [address, file]. */
export const pagesOf = (files) => files.map((f) => {
  let m;
  if ((m = f.match(/^(?:.*\/)?app\/(.*\/)?page\.(?:[jt]sx?|mdx)$/))) return [`/${(m[1] || '').replace(/\([^)]*\)\//g, '').replace(/\/$/, '')}`, f];
  if ((m = f.match(/^(?:src\/)?pages\/((?!api\/|_).*)\.(?:[jt]sx?|astro|vue|mdx?)$/))) return [`/${m[1].replace(/(^|\/)index$/, '')}`, f];
  if ((m = f.match(/^(?:.*\/)?src\/routes\/(.*\/)?\+page\.svelte$/))) return [`/${(m[1] || '').replace(/\([^)]*\)\//g, '').replace(/\/$/, '')}`, f];
  if (/^[^/]+\.(html|php)$/.test(f)) return [`/${f}`, f];
  return null;
}).filter(Boolean);
export const adminish = /(^|\/|\b)(admin|dashboard|editor|manage|studio|cms|backoffice)(\/|\b|$)/i;

// ---------- What changed since the documents were written ----------

export function git(cwd, ...args) {
  const r = spawnSync('git', ['-c', 'core.quotepath=off', ...args], { cwd, encoding: 'utf8', maxBuffer: 1 << 26 });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** Files changed since `since`, or since the last commit that touched handover/docs. Paths start at the repo root. */
export function changedFiles(dir, since) {
  if (git(dir, 'rev-parse', 'HEAD') === null) die('This needs a git repository, to see which files changed.');
  const from = since || git(dir, 'log', '-1', '--format=%H', '--', 'docs');
  if (!from) die('Commit handover/docs first, or say where to start with --since <commit>.');
  if (!/^[\w./~^]/.test(from) || git(dir, 'rev-parse', '--verify', '--quiet', `${from}^{commit}`) === null) {
    die(`Can't find the commit ${from}. In GitHub Actions, check out with fetch-depth: 0.`);
  }
  const top = git(dir, 'rev-parse', '--show-toplevel');
  const files = git(top, 'diff', '--name-only', from) ?? die(`git couldn't compare with ${from}.`);
  return files.split('\n').filter((f) => f && !/(^|\/)handover\//.test(f));
}

/** Sections whose watched files changed. A watch path is a file, a folder, or a pattern with *. */
export function staleSections(docs, files) {
  const test = (w) => {
    const re = new RegExp(`^${w.replace(/^\.?\//, '').replace(/\/$/, '').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, (m) => (m.length > 1 ? '.*' : '[^/]*'))}(/|$)`);
    return files.find((f) => re.test(f));
  };
  return docs.flatMap((doc) => doc.sections.map((section) => ({ doc, section, because: section.watch.map(test).find(Boolean) }))).filter((x) => x.because);
}

/** "1 video", "2 videos" */
export const howMany = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

// ---------- Client Handover Hub (optional) ----------

export const HUB = 'https://handoverhub.site';

const howToConnect = (hub) => {
  const file = path.join(os.homedir(), '.client-handover', 'connect.mjs');
  const [first, run] = fs.existsSync(file) ? ['', `"${file}"`] : [`Download ${hub}/connect.php and save it as connect.mjs in a temporary folder. `, 'connect.mjs'];
  return `This computer isn't connected to an account yet. A free one is enough. If the user wants the guide online:
${first}Run: node ${run} --connect
It opens the user's browser, where they log in or sign up and press Allow. Then run this again.`;
};

/** The account this computer is connected to, saved by connect.mjs. Where there is none, such as GitHub Actions, HANDOFF_API_KEY is used. */
export function hubSettings() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.client-handover', 'account.json'), 'utf8')); } catch { /* not connected */ }
  const wanted = (process.env.HANDOFF_URL || '').replace(/\/+$/, '');
  // The connected account goes first: an old key left in the computer's settings must not take its place.
  if (saved.key && saved.hub && (!wanted || wanted === saved.hub)) return { baseUrl: saved.hub, apiKey: saved.key };
  const baseUrl = wanted || HUB;
  const apiKey = process.env.HANDOFF_API_KEY || '';
  if (!apiKey) die(howToConnect(baseUrl));
  return { baseUrl, apiKey };
}

export async function api({ baseUrl, apiKey }, method, route, body) {
  const isForm = body instanceof FormData;
  const headers = { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' };
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(`${baseUrl}/api.php${route}`, { method, headers, body: body ? (isForm ? body : JSON.stringify(body)) : undefined });
  } catch (e) {
    die(`Can't reach ${baseUrl}. (${e.cause?.code || e.message})`);
  }
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    die(`${method} ${route} didn't return JSON (HTTP ${res.status}). Check HANDOFF_URL.\n${text.slice(0, 200)}`);
  }
  if (!res.ok || data.ok === false) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
  return data;
}

const plainName = (s) => String(s || '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const siteHost = (u) => { if (!u) return ''; try { return new URL(/^https?:/i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, ''); } catch { return ''; } };
const label = (x) => `${x.client_name}${x.site_url ? ` (${siteHost(x.site_url)})` : ''}`;

/** Guides in the account that look like this project's client: the same name or the same website. */
export const lookAlikes = (info, hubs) => hubs.filter((h) => plainName(h.client_name) === plainName(info.client_name) || (siteHost(info.site_url) && siteHost(h.site_url) === siteHost(info.site_url)));

/** Stops when the guide this folder points to has another name or website. A copied project still points to the old client. */
export function checkSameClient(info, hub) {
  const [a, b] = [siteHost(info.site_url), siteHost(hub.site_url)];
  if (plainName(info.client_name) === plainName(hub.client_name) && (!a || !b || a === b)) return;
  die(`Nothing was changed, because this may be the wrong client.
  This project is for:         ${label(info)}
  It's linked to the guide of: ${label(hub)}, ${hub.url}

Ask the user which it is:
- The same client, with a new name or website: run publish.mjs with --same-client
- Another client, for example because this project started as a copy: run publish.mjs with --new, which leaves that guide alone`);
}
