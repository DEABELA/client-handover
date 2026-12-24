#!/usr/bin/env node
// Puts the client guide on a Client Handover Hub: one link that stays up to date. Creates it the first time, updates it after that.
//
//   node publish.mjs [handover] [--docs editor,support] [--live] [--merged] [--use 12 | --new | --same-client] [--videos-only] [--dry-run]
//
// --docs  which documents to publish (default: editor). developer and access stay private.
// --live  let the client open it. Without this a new hub is a draft, and a live hub stays live.
//
// --merged  the text that was changed on the website is now in handover/docs too, so it's fine to replace it
//
// It stops and asks when it can't be sure which client this is. The answer is one of these:
// --use 12       the client is already in the account, as guide 12
// --new          a client that isn't in the account yet
// --same-client  the linked guide is right, and its name or website changed
//
// The account comes from the setup message in Settings at https://handoverhub.site.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { howMany, api, checkSameClient, die, hubSettings, inLanguage, loadHandover, lookAlikes, parseArgs, readJson, slug } from './lib.mjs';

const { flags, rest } = parseArgs(process.argv.slice(2), ['--docs', '--use']);
const { dir, info, docs, languages, videos } = loadHandover(rest[0]);
const names = String(flags.docs || 'editor').split(',').map((s) => s.trim());
const secret = names.filter((n) => ['developer', 'access'].includes(n));
if (secret.length) die(`${secret.join(' and ')} should stay private. Send it directly to the person who needs it.`);
const chosen = names.map((n) => docs.find((d) => d.name === n) || die(`There is no handover/docs/${n}.md`));
// The same documents in the other languages (Pro). Sections go together by their place in the document.
const translated = languages.map(({ code, docs: list }) => ({ code, docs: chosen.map((d) => {
  const same = list.find((x) => x.name === d.name) || die(`There is no handover/docs/${code}/${d.name}.md. Write it, or take "${code}" out of "languages" in handover.json.`);
  if (same.sections.length !== d.sections.length) die(`handover/docs/${code}/${d.name}.md has ${same.sections.length} sections and ${d.name}.md has ${d.sections.length}. They need the same ones, in the same order.`);
  return same;
}) }));
const open = [...chosen, ...translated.flatMap((l) => l.docs)].filter((d) => /\[ask:/i.test(d.text)).map((d) => d.name);
if (open.length && flags.live) die(`${open.join(' and ')} still has open questions. Answer them, or publish a draft without --live.`);

const sections = chosen.flatMap((d) => d.sections);
const list = [];
const videoKey = (s) => (/^https?:/.test(s.video) ? slug(s.title) : videos[s.video] ? s.video : '');
for (const s of sections) {
  const key = videoKey(s);
  if (!key || list.some((v) => v.key === key)) continue;
  const { shots, ...video } = videos[key] || {}; // step pictures are for the PDFs
  list.push(/^https?:/.test(s.video) ? { key, title: s.title, url: s.video, watch: s.watch } : { key, ...video, watch: s.watch });
  for (const { code } of languages) {
    const other = inLanguage(key, code);
    if (!videos[other]) continue; // then this language shows the main video
    const { shots, ...fields } = videos[other];
    list.push({ key: other, ...fields, language: code, watch: [] });
  }
}
// The heading each task goes under: from its own "area:", or from the list the user chose from (Pro).
const planFile = path.join(dir, 'plan.json');
const plan = fs.existsSync(planFile) ? readJson(planFile).items || [] : [];
const areaOf = (s) => s.area || plan.find((x) => x.id === s.video || slug(x.title) === slug(s.title))?.area;
const dontTouch = (all) => all.filter((s) => s.keep).flatMap((s) => [...s.body.matchAll(/^\s*[-*]\s+(.*)/gm)].map((m) => m[1]));
const taken = new Set();
const keyOf = (s) => { // what a task is called in every language
  let key = slug(s.title);
  for (let n = 2; taken.has(key); n++) key = `${slug(s.title)}-${n}`;
  taken.add(key);
  return key;
};
const tasks = sections.map((s, i) => ({ s, i })).filter(({ s }) => !s.keep).map((t) => ({ ...t, key: keyOf(t.s) }));
const body = {
  language: info.language || 'en',
  client_name: info.client_name, site_name: info.site_name || '', site_url: info.site_url || '', welcome_text: chosen[0].intro,
  dont_touch: dontTouch(sections),
  guide: tasks.map(({ s, key }) => ({ key, title: s.title, area: areaOf(s), body: s.body, video_key: videoKey(s), watch: s.watch })),
  videos: list.filter((v) => !v.language), guide_checked: true,
  translations: Object.fromEntries(translated.map(({ code, docs: same }) => {
    const theirs = same.flatMap((d) => d.sections);
    const care = info.care_plan?.[code];
    return [code, { welcome_text: same[0].intro, dont_touch: dontTouch(theirs), ...(care && { care_plan: care }),
      guide: tasks.map(({ s, i, key }) => ({ key, title: theirs[i].title, area: theirs[i].area, body: theirs[i].body, video_key: videos[inLanguage(videoKey(s), code)] ? inLanguage(videoKey(s), code) : videoKey(s) })) }];
  })),
};
if (info.care_plan?.text) body.care_plan = { text: info.care_plan.text, price: info.care_plan.price, url: info.care_plan.url };
if (!body.guide.length) die('There are no sections to publish.');
if (flags['dry-run']) {
  console.log(`✓ Ready to send: ${howMany(body.guide.length, 'section')}, ${howMany(list.length, 'video')}, ${howMany(body.dont_touch.length, '"please don\'t change" item')}${translated.length ? `, in ${translated.length + 1} languages` : ''}.`);
  process.exit();
}

const HEADING = 'the heading above ';
const settings = hubSettings();
const idFile = path.join(dir, '.hub-id');
const sentFile = path.join(dir, '.uploaded.json');
const baseFile = path.join(dir, '.on-hub.json');
// What was uploaded before counts only for the guide it went to.
const sent = fs.existsSync(sentFile) && !flags.use && !flags.new ? JSON.parse(fs.readFileSync(sentFile, 'utf8')) : {};
try {
  let id = fs.existsSync(idFile) && !flags.new ? fs.readFileSync(idFile, 'utf8').trim() : '';
  if (flags.use) {
    if (!/^\d+$/.test(flags.use)) die('Put the number of the guide after --use.');
    id = flags.use;
  }
  const isNew = !id;
  let hub;
  if (id) {
    hub = (await api(settings, 'GET', `/hubs/${id}`).catch((e) => {
      if (e.status !== 404) throw e;
      die(`Hub ${id} isn't in this account. If this client needs a new guide, run this again with --new.`);
    })).hub;
    if (flags.use) {
      // Nothing from this folder is there yet, so whatever the guide says now was written on the website.
      fs.writeFileSync(idFile, id);
      fs.writeFileSync(baseFile, '{}');
    } else if (!flags['same-client']) checkSameClient(info, hub);
  } else {
    const alike = flags.new ? [] : lookAlikes(info, (await api(settings, 'GET', '/hubs')).hubs);
    if (alike.length) {
      die(`Nothing was uploaded yet, because this client may already be in the account:
${alike.map((h) => `  ${h.id}: ${h.client_name}${h.site_url ? `, ${h.site_url}` : ''} (${h.status}), ${h.url}`).join('\n')}

Ask the user if it's the same client:
- Yes: run this again with --use ${alike[0].id}${alike.length > 1 ? ' (or the number of the right one)' : ''}
- No, it's another client: run this again with --new`);
    }
    hub = (await api(settings, 'POST', '/hubs', { client_name: body.client_name, site_name: body.site_name, site_url: body.site_url })).hub;
    id = String(hub.id);
    fs.writeFileSync(idFile, id);
    console.log(`✓ Made a hub for ${body.client_name}`);
  }

  // Someone may have changed the guide on the website since the last upload. Don't write over that.
  const now = snapshot(hub);
  if (!isNew && !flags['videos-only'] && !flags.merged && fs.existsSync(baseFile)) {
    const before = JSON.parse(fs.readFileSync(baseFile, 'utf8'));
    const ours = snapshot(body);
    const changes = [
      ...Object.keys(now).filter((t) => now[t] !== (before[t] ?? '') && now[t] !== ours[t] && !(t.startsWith(HEADING) && !(t in ours))).map((t) => `${t in before ? 'CHANGED' : 'NEW'}: ${t}\n${now[t]}`),
      ...Object.keys(before).filter((t) => !(t in now) && t in ours).map((t) => `DELETED: ${t}`),
    ];
    if (changes.length) {
      die(`Nothing was uploaded, because the guide was edited on the website since the last upload:\n\n${changes.join('\n\n')}\n\nPut these edits into handover/docs, then run this again with ${flags.use ? `--use ${id} ` : flags['same-client'] ? '--same-client ' : ''}--merged.`);
    }
  }

  const files = list.filter((v) => !v.url);
  const max = files.length ? (await api(settings, 'GET', '/me')).account.max_video_mb : 0;
  const there = new Set(hub.videos.map((v) => v.key));
  for (const v of files) {
    const data = fs.readFileSync(path.join(dir, 'videos', `${v.key}.mp4`));
    const mark = crypto.createHash('sha256').update(data).digest('hex');
    if (there.has(v.key) && sent[v.key] === mark) { console.log(`  ${v.key}: no change`); continue; }
    if (data.length / 1048576 > max) die(`${v.key}.mp4 is ${(data.length / 1048576).toFixed(1)} MB. This hub takes up to ${max} MB.`);
    const form = new FormData();
    for (const k of ['key', 'title', 'description', 'duration']) form.set(k, v[k] || '');
    form.set('watch', v.watch.join('\n'));
    if (v.language) form.set('language', v.language);
    form.set('file', new Blob([data], { type: 'video/mp4' }), `${v.key}.mp4`);
    const captions = path.join(dir, 'videos', `${v.key}.vtt`);
    if (fs.existsSync(captions)) form.set('captions', new Blob([fs.readFileSync(captions)], { type: 'text/vtt' }), `${v.key}.vtt`);
    await api(settings, 'POST', `/hubs/${id}/videos`, form);
    sent[v.key] = mark;
    fs.writeFileSync(sentFile, JSON.stringify(sent, null, 2));
    console.log(`✓ Uploaded ${v.key}`);
  }

  if (!flags['videos-only']) {
    // "live" is set last, once the videos are there. An update never takes a live hub away from the client.
    const status = flags.live ? 'live' : isNew ? 'draft' : undefined;
    hub = (await api(settings, 'PUT', `/hubs/${id}`, status ? { ...body, status } : body)).hub;
    fs.writeFileSync(baseFile, JSON.stringify(snapshot(hub), null, 2));
    console.log(`✓ Saved ${howMany(body.guide.length, 'section')}`);
  }
  console.log(`\nClient link: ${hub.url}${hub.status === 'live' ? '' : '  (draft: only you can open it)'}\nEdit:        ${hub.edit_url}`);
} catch (e) {
  die(e.message);
}

/** The parts of a guide that people edit, as title => text. A task's heading is a part of its own. Other languages have theirs as "es: title". */
function snapshot(hub, mark = '') {
  const clean = (t) => String(t || '').replace(/\r\n?/g, '\n').trim();
  const parts = [['(welcome text)', clean(hub.welcome_text)], ["(please don't change)", (hub.dont_touch || []).map(clean).join('\n')], ...hub.guide.map((s) => [s.title, clean(s.body)])].map(([t, text]) => [mark + t, text]);
  return Object.fromEntries([...parts, ...hub.guide.filter((s) => s.area).map((s) => [HEADING + mark + s.title, clean(s.area)]),
    ...Object.entries(hub.translations || {}).flatMap(([code, t]) => Object.entries(snapshot(t, `${code}: `)))]);
}
