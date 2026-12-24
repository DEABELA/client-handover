#!/usr/bin/env node
// Checks handover/docs/*.md and turns them into web pages: handover/send/ for the client, and handover/private/ for
// the developer document and the accounts list. A second language (Pro) goes in a folder of its own: handover/send/es/.
//
//   node build.mjs [handover]            check, then build
//   node build.mjs --check               check only
//   node build.mjs --stale [--since x]   list the sections whose files changed since the docs were last committed

import fs from 'node:fs';
import path from 'node:path';
import { HUB, changedFiles, dataUri, die, escapeHtml as e, inLanguage, inkOn, loadHandover, parseArgs, slug, staleSections } from './lib.mjs';
import { englishName, isRtl, languageName, wordsIn } from './words.mjs';

const { flags, rest } = parseArgs(process.argv.slice(2), ['--since']);
const { dir, info, docs, languages, brand, videos } = loadHandover(rest[0]);
if (!docs.length) die('There are no documents in handover/docs yet.');

if (flags.stale) {
  const files = changedFiles(dir, flags.since);
  const stale = staleSections(docs, files);
  console.log(stale.length ? stale.map((s) => `! ${s.doc.name}.md, "${s.section.title}": ${s.because} changed${videos[s.section.video] ? `, and so may the video "${s.section.video}"` : ''}`).join('\n') + (languages.length ? `\n  Change the same sections in ${languages.map((l) => `docs/${l.code}`).join(' and ')} too.` : '')
    : `✓ ${files.length} files changed and none of them affect the documents.`);
  process.exit();
}

// ---------- Check ----------
const SECRET = /\b(sk[-_](live|test|ant|proj)[-_]\w{8,}|rk_live_\w{8,}|whsec_\w{8,}|AKIA[A-Z0-9]{16}|gh[pousr]_\w{20,}|github_pat_\w{20,}|xox[abprs]-[\w-]{10,}|AIza[\w-]{30,}|hk_\w{16,}|eyJ[\w-]{15,}\.[\w-]{10,}\.)|-----BEGIN [A-Z ]*PRIVATE KEY|\b\w+:\/\/[^\s:/@]+:[^\s:/@]+@|\b(password|passcode|pin)\b\s*(is|:|=)\s*(?!in\b|kept\b|saved\b|stored\b|with\b|the\b|your\b|a\b|\[)[^\s|]{4,}|(contraseña|clave|mot de passe|passwor[dt]|kennwort|senha|palavra-passe|wachtwoord|hasło)\s*[:=]\s*(?=\S*\d)\S{4,}/i;
const JARGON = /\b(deploy(ed|s|ment)?|repo(sitory)?|commit|CMS|env(ironment)? variables?|frontend|backend|front-end|back-end|component|endpoint|API|npm|localhost|webhook|DNS|CDN|SSL)\b/g;
const TECHNICAL = new Set(['developer', 'access']);
const secrets = [];
const notes = [];
const questions = [];
const english = /^en\b/i.test(info.language || 'en');
for (const l of languages) l.docs.forEach((d) => { d.name = `${l.code}/${d.name}`; });
for (const doc of [...docs, ...languages.flatMap((l) => l.docs)]) {
  const plain = english && !doc.name.includes('/'); // the word list is English
  if (!doc.title) notes.push(`${doc.name}.md has no "# Title"`);
  if (!doc.sections.length) notes.push(`${doc.name}.md has no "## Section"`);
  const words = new Set();
  let fenced = false;
  doc.text.split(/\r?\n/).forEach((line, i) => {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (SECRET.test(line)) secrets.push(`${doc.name}.md line ${i + 1}`);
    for (const m of line.matchAll(/\[ask:\s*([^\]]+)\]/gi)) questions.push(`${doc.name}.md: ${m[1]}`);
    if (/\b(TODO|TBD|XXX|lorem ipsum)\b/i.test(line)) notes.push(`${doc.name}.md line ${i + 1} is unfinished: ${line.trim().slice(0, 60)}`);
    if (plain && !TECHNICAL.has(doc.name) && !fenced && !/^\s*<!--/.test(line)) for (const m of line.replace(/`[^`]*`|\*\*[^*]*\*\*|https?:\S+/g, '').matchAll(JARGON)) words.add(m[0]);
  });
  if (words.size) notes.push(`${doc.name}.md uses developer words: ${[...words].join(', ')}`);
  for (const s of doc.sections) {
    const count = s.body.split(/\s+/).length;
    if (!TECHNICAL.has(doc.name) && count > 200) notes.push(`${doc.name}.md, "${s.title}" is ${count} words. Split it.`);
    if (s.video && !/^https?:/.test(s.video) && !videos[s.video]) notes.push(`"${s.title}" names the video "${s.video}", which isn't recorded yet`);
  }
}
// Every language should say the same things.
for (const l of languages) {
  for (const doc of docs.filter((d) => !TECHNICAL.has(d.name))) {
    const same = l.docs.find((d) => d.name === `${l.code}/${doc.name}`);
    if (!same) notes.push(`docs/${l.code}/${doc.name}.md is missing, so there's no ${englishName(l.code)} version of it`);
    else if (same.sections.length !== doc.sections.length) notes.push(`docs/${l.code}/${doc.name}.md has ${same.sections.length} sections and ${doc.name}.md has ${doc.sections.length}. They should match, in the same order`);
    else doc.sections.forEach((s, i) => { if (s.video !== same.sections[i].video) notes.push(`docs/${l.code}/${doc.name}.md, "${same.sections[i].title}" should have the same hidden line as "${s.title}"`); });
    for (const s of doc.sections) if (videos[s.video] && !videos[inLanguage(s.video, l.code)]) notes.push(`"${s.title}" has no ${englishName(l.code)} video yet, so it shows the other one`);
  }
}
if (secrets.length) die(`This looks like a password or key. Take it out before you share anything:\n  - ${secrets.join('\n  - ')}`);
if (questions.length) console.log(`? ${questions.length} open question(s):\n  - ${questions.join('\n  - ')}`);
if (notes.length) console.log(`! Worth fixing:\n  - ${notes.join('\n  - ')}`);
if (flags.check) {
  if (!questions.length && !notes.length) console.log(`✓ ${docs.length} documents, nothing to fix.`);
  process.exit();
}

// ---------- Markdown to HTML ----------
let lang = info.language || 'en'; // the one being built right now
let words = wordsIn(lang, info);
const inline = (s) => e(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/(^|[^\w*])\*(?!\s)(.+?)\*(?!\w)/g, '$1<em>$2</em>')
  .replace(/\[ask:\s*([^\]]+)\]/gi, (_, q) => `<mark>${e(words.confirm)}: ${q}</mark>`)
  .replace(/\[([^\]]+)\]\(((?:https?:|mailto:|tel:)[^)\s]+)\)/g, '<a href="$2">$1</a>');

function render(md) {
  const html = [];
  const lines = md.split(/\r?\n/);
  let list = '';
  const close = () => { if (list) html.push(`</${list}>`); list = ''; };
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let m;
    if (/^\s*```/.test(line)) {
      close();
      const code = [];
      while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]);
      html.push(`<pre><code>${e(code.join('\n'))}</code></pre>`);
    } else if (/^\s*\|/.test(line) && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1] || '')) {
      close();
      const head = cells(line);
      const rows = [];
      for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]); i++) rows.push(cells(lines[i]));
      i--;
      html.push(`<div class="t"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else if ((m = line.match(/^\s*(\d+[.)]|[-*])\s+(?:\[([ xX])\]\s+)?(.*)/))) {
      const tag = /\d/.test(m[1]) ? 'ol' : 'ul';
      if (list !== tag) { close(); html.push(tag === 'ol' ? `<ol start="${parseInt(m[1], 10)}">` : '<ul>'); list = tag; }
      html.push(m[2] ? `<li class="c"><label><input type="checkbox"${m[2] === ' ' ? '' : ' checked'}> <span>${inline(m[3])}</span></label></li>` : `<li>${inline(m[3])}</li>`);
    } else if (!line.trim() || /^\s*<!--.*-->\s*$/.test(line)) {
      // Blank lines between steps don't restart the numbering.
      if (!/^\s*(\d+[.)]|[-*])\s/.test(lines.slice(i + 1).find((l) => l.trim()) || '')) close();
    } else {
      close();
      if ((m = line.match(/^###+\s+(.*)/))) html.push(`<h3>${inline(m[1])}</h3>`);
      else if ((m = line.match(/^>\s?(.*)/))) html.push(`<p class="tip">${inline(m[1])}</p>`);
      else html.push(`<p>${inline(line)}</p>`);
    }
  }
  close();
  return html.join('\n');
}

// ---------- Pages ----------
const send = path.join(dir, 'send');
const priv = path.join(dir, 'private');
fs.mkdirSync(send, { recursive: true });
const ignore = path.join(dir, '.gitignore');
if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, 'send/\nprivate/\nvideos/\n.uploaded.json\n.session.json\n');
const logo = brand.logo ? dataUri(path.resolve(dir, brand.logo)) : '';
const css = `*{box-sizing:border-box}body{margin:0;font:18px/1.6 "Funnel Sans","Segoe UI",system-ui,sans-serif;color:#121813;background:#fff}
.a{height:14px;background:${brand.primary};print-color-adjust:exact;-webkit-print-color-adjust:exact}
main{max-width:740px;margin:0 auto;padding:36px 24px 56px}h1{font-size:clamp(32px,6vw,42px);line-height:1.1;letter-spacing:-.02em;margin:0 0 14px;text-wrap:balance}nav.la{display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:22px}nav.la [aria-current]{font-weight:700;text-decoration:none}h2{font-size:26px;line-height:1.2;margin:0 0 10px}h3{font-size:19px;margin:18px 0 6px}
img.l{max-height:44px;background:${brand.primary};padding:9px 14px;margin-bottom:26px;display:block}a{color:inherit}a:focus-visible,input:focus-visible{outline:3px solid ${brand.primary};outline-offset:3px}
section{padding:28px 0 6px;scroll-margin-top:12px}ol,ul{padding-inline-start:1.4em}li{margin:6px 0}li.c{list-style:none;margin-inline-start:-1.4em}li.c label{display:flex;gap:12px;align-items:baseline}li.c input{width:18px;height:18px;flex:none;accent-color:${brand.primary}}
.tip{background:#F2F3EE;padding:10px 14px}mark{background:#FFE9A8;color:inherit;padding:1px 5px;border-radius:3px}.t{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:16px}th,td{text-align:start;vertical-align:top;padding:8px 12px 8px 0;border-bottom:1px solid #D5DAD0}
code{font-size:.9em;background:#F2F3EE;padding:1px 5px;border-radius:4px;overflow-wrap:anywhere}pre{background:#F2F3EE;padding:14px 16px;overflow-x:auto}pre code{padding:0;background:none;overflow-wrap:normal}
video{width:100%;border:5px solid #121813;margin:6px 0 12px;background:#000;aspect-ratio:16/9}.keep{background:${brand.primary};color:${inkOn(brand.primary)};padding:22px 26px;margin-top:30px;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.shots{margin:0 0 14px}.shots summary{cursor:pointer;font-weight:600}.shots div{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:12px}.shots figure{margin:0}.shots img{width:100%;display:block;border:1px solid #B4BCB0}.shots figcaption{font-size:15px;line-height:1.4;margin-top:6px}@media(max-width:560px){.shots div{grid-template-columns:1fr}}
.docs{list-style:none;padding:0;margin:26px 0 0}.docs li{margin:0;padding:18px 0;border-top:1px solid #D5DAD0}.docs a{font-size:22px;font-weight:700}.docs p{margin:4px 0 0}nav{font-size:16px}footer{padding-top:34px;font-size:15px}
@media print{video,nav,.shots summary{display:none}figure{break-inside:avoid}.shots div{grid-template-columns:1fr 1fr;gap:10pt}.shots figcaption{font-size:10pt}body{font-size:12pt}main{padding:20px 0 0;max-width:none}h1{font-size:30pt}h2{font-size:17pt;break-after:avoid}h3{break-after:avoid}section{padding:14pt 0 0}li,tr,.tip,.keep{break-inside:avoid}table{font-size:10.5pt}pre{white-space:pre-wrap}.keep{margin-top:18pt;padding:14pt 18pt}footer{padding-top:18pt}@page{margin:14mm 16mm}}`;
const codes = [info.language || 'en', ...languages.map((l) => l.code)];
/** Links to the same page in the other languages. */
const otherLanguages = (file) => (codes.length < 2 ? '' : `<nav class="la" aria-label="${e(words.language)}">${codes.map((c, i) => {
  const from = lang === codes[0] ? '' : '../';
  return c === lang ? `<a aria-current="page" lang="${e(c)}">${e(languageName(c))}</a>` : `<a href="${i ? `${from}${c}/` : from}${file}" lang="${e(c)}" hreflang="${e(c)}">${e(languageName(c))}</a>`;
}).join('')}</nav>\n`);
const page = (title, body, file = '') => `<!doctype html>
<html lang="${e(lang)}"${isRtl(lang) ? ' dir="rtl"' : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${e(title)}</title><style>${css}</style></head><body><div class="a"></div><main>
${logo ? `<img class="l" src="${logo}" alt="${e(brand.studio)}">\n` : ''}${file && otherLanguages(file)}${body}
<footer>${[brand.studio && `${e(words.from)} ${e(brand.studio)}.`, brand.credit && `${e(words.made)} <a href="${HUB}">Client Handover Hub</a>.`].filter(Boolean).join(' ')}</footer></main>${body.includes('class="shots"') ? "<script>addEventListener('beforeprint',()=>document.querySelectorAll('.shots').forEach((d)=>{d.open=true}))</script>" : ''}</body></html>`;

/** The video that goes above the steps, and the pictures that go below them. */
function player(key) {
  if (/^https?:/.test(key)) return [`<p><a href="${e(key)}">${e(words.watch)}</a></p>`, ''];
  const up = lang === codes[0] ? '' : '../';
  if (up && videos[inLanguage(key, lang)]) key = inLanguage(key, lang);
  if (!key || !videos[key]) return ['', ''];
  fs.mkdirSync(path.join(send, 'videos'), { recursive: true });
  const shots = (videos[key].shots || []).map((text, i) => ({ text, file: `${key}-${i + 1}.jpg` })).filter((s) => fs.existsSync(path.join(dir, 'videos', s.file)));
  for (const file of [`${key}.mp4`, `${key}.vtt`, `${key}.jpg`, ...shots.map((s) => s.file)]) {
    const from = path.join(dir, 'videos', file);
    if (fs.existsSync(from)) fs.copyFileSync(from, path.join(send, 'videos', file));
  }
  // A video can't be printed, so the pictures open by themselves on paper and in PDFs.
  const pictures = shots.length ? `<details class="shots"><summary>${e(words.pictures)}</summary><div>${shots.map((s, i) => `<figure><img src="${up}videos/${s.file}" alt="" loading="lazy"><figcaption>${i + 1}. ${e(s.text)}</figcaption></figure>`).join('')}</div></details>` : '';
  const spoken = videos[key].language || codes[0];
  // A video without a voice has its captions in the picture, and no file for them.
  const track = fs.existsSync(path.join(dir, 'videos', `${key}.vtt`)) ? `<track kind="captions" src="${up}videos/${key}.vtt" srclang="${e(spoken)}" label="${e(languageName(spoken))}">` : '';
  return [`<video controls preload="none" src="${up}videos/${key}.mp4" poster="${up}videos/${key}.jpg">${track}</video>`, pictures];
}

const order = ['owner', 'editor', 'support', 'marketer', 'developer', 'access', 'signoff'];
const bare = (doc) => doc.name.replace(/^.*\//, '');
const first = (d) => (d.intro.split(/\n\s*\n/)[0] || '').replace(/\n/g, ' ');
function build(list, folder) {
  list.sort((a, b) => (order.indexOf(bare(a)) + 1 || 99) - (order.indexOf(bare(b)) + 1 || 99));
  for (const doc of list) {
    const name = bare(doc);
    const secret = TECHNICAL.has(name);
    const toc = doc.sections.length > 5 ? `<nav><ul>${doc.sections.map((s) => `<li><a href="#${slug(s.title)}">${inline(s.title)}</a></li>`).join('')}</ul></nav>` : '';
    const body = doc.sections.map((s) => {
      const [video, pictures] = player(s.video);
      return `<section id="${slug(s.title)}"${s.keep ? ' class="keep"' : ''}><h2>${inline(s.title)}</h2>${video}${render(s.body)}${pictures}</section>`;
    }).join('\n');
    const to = secret ? priv : folder;
    fs.mkdirSync(to, { recursive: true });
    fs.writeFileSync(path.join(to, `${name}.html`), page(`${doc.title}, ${info.client_name}`, `<h1>${inline(doc.title)}</h1>\n${render(doc.intro)}\n${toc}\n${body}`, secret ? '' : `${name}.html`));
  }
  const site = `<a href="${e(info.site_url)}">${e(info.site_name || info.site_url)}</a>`;
  const title = words.title.replace('{name}', () => info.client_name);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'index.html'), page(title, `<h1>${e(title)}</h1>
${info.site_url ? `<p>${e(words.about).replace('{site}', () => site)}</p>` : ''}
<ul class="docs">${list.filter((d) => !TECHNICAL.has(bare(d))).map((d) => `<li><a href="${bare(d)}.html">${inline(d.title)}</a><p>${inline(first(d))}</p></li>`).join('')}</ul>`, 'index.html'));
}
build(docs, send);
for (const l of languages) {
  lang = l.code;
  words = wordsIn(lang, info);
  // A document that isn't translated yet is there in the main language, so no link leads nowhere. The private ones are in one language.
  build(docs.filter((d) => !TECHNICAL.has(d.name)).map((d) => l.docs.find((x) => bare(x) === d.name) || d), path.join(send, l.code));
}
const at = (p) => path.relative(process.cwd(), p).replace(/\\/g, '/') || '.';
const shared = docs.filter((d) => !TECHNICAL.has(d.name));
if (shared.length) console.log(`✓ For the client: ${at(send)}/index.html (${shared.map((d) => d.name).join(', ')})${languages.length ? `, also in ${languages.map((l) => englishName(l.code)).join(' and ')}` : ''}`);
if (docs.length > shared.length) console.log(`✓ Private: ${docs.filter((d) => TECHNICAL.has(d.name)).map((d) => `${at(priv)}/${d.name}.html`).join(', ')}`);
