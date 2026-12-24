#!/usr/bin/env node
// Records short videos of tasks on the real website, with a pointer, a voice and captions, in every language of the handover.
//
//   node record.mjs all [--new]     --new: only those without a video, or whose walkthrough changed since
//   node record.mjs handover/walkthroughs/change-hours.json [--voice am_michael] [--no-voice] [--burn-captions] [--headed]
//
// Output in handover/videos: <key>.mp4 (sound and captions inside), <key>.vtt, <key>.jpg, a picture of each step
// (<key>-1.jpg and so on), and a line in videos.json. Other languages are <key>--es.mp4 and so on, made from the same take.
// Uses the log-in saved by `inspect.mjs --login`, if there is one. Selectors, voices and languages: see references/video.md.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { die, extraLanguages, howMany, inLanguage, parseArgs } from './lib.mjs';
import { film, readWalkthrough } from './film.mjs';
import { englishName, wordsIn } from './words.mjs';
import { speak, speaks } from './voice.mjs';

const { flags, rest } = parseArgs(process.argv.slice(2), ['--voice']);
if (!rest.length) die('Usage: node record.mjs all, or node record.mjs handover/walkthroughs/<key>.json');

/** The languages this walkthrough has words for. */
function versionsOf({ spec, info }) {
  const main = info.language || 'en';
  const list = [{ key: spec.key, lang: main, title: spec.title || spec.key, description: spec.description, captions: spec.steps.map((s) => s.caption || ''), words: wordsIn(main, info) }];
  const missing = [];
  for (const code of extraLanguages(info)) {
    const t = spec.translations?.[code];
    if (!t) { missing.push(code); continue; }
    if (!t.title || !Array.isArray(t.captions) || t.captions.length !== spec.steps.length) {
      die(`${spec.key}: the ${englishName(code)} translation needs a "title" and ${howMany(spec.steps.length, 'caption')}, one for each step in the same order. Use "" for a step without one.`);
    }
    list.push({ key: inLanguage(spec.key, code), lang: code, other: true, title: t.title, description: t.description, captions: t.captions.map((c, i) => (spec.steps[i].caption ? c || spec.steps[i].caption : '')), words: wordsIn(code, info) });
  }
  return { list, missing };
}

if (rest.length > 1 || rest[0] === 'all') {
  // One at a time, each in its own process, so one that fails doesn't stop the others.
  const folder = path.join('handover', 'walkthroughs');
  const specs = rest[0] !== 'all' ? rest : fs.existsSync(folder) ? fs.readdirSync(folder).filter((f) => f.endsWith('.json')).map((f) => path.join(folder, f)) : [];
  if (!specs.length) die(`There are no walkthroughs in ${folder}.`);
  const todo = flags.new ? specs.filter((f) => versionsOf(readWalkthrough(f)).list.some(({ key }) => {
    const video = path.join(path.dirname(f), '..', 'videos', `${key}.mp4`);
    return !fs.existsSync(video) || fs.statSync(f).mtimeMs > fs.statSync(video).mtimeMs;
  })) : specs;
  const options = process.argv.slice(2).filter((a) => !rest.includes(a));
  const failed = todo.filter((f) => spawnSync(process.execPath, [process.argv[1], f, ...options], { stdio: 'inherit' }).status !== 0);
  if (failed.length) die(`${failed.length} of ${todo.length} not recorded: ${failed.map((f) => path.basename(f, '.json')).join(', ')}`);
  console.log(todo.length ? `✓ Recorded ${howMany(todo.length, 'video')}` : '✓ Nothing new to record');
  process.exit();
}

const it = readWalkthrough(rest[0]);
const { spec, root, info } = it;
const { list: versions, missing } = versionsOf(it);
if (missing.length) console.warn(`! ${path.basename(rest[0])} has no words in ${missing.map(englishName).join(' or ')} yet, so there's no video in ${missing.length > 1 ? 'those languages' : 'that language'}. Add them under "translations".`);

// The voice comes first, so each step can wait for its sentence.
for (const v of versions) {
  v.speech = null;
  if (flags['no-voice']) continue;
  if (!speaks(v.lang)) { console.warn(`! There's no voice for ${englishName(v.lang)}, so that video has its captions in the picture.`); continue; }
  try {
    v.speech = await speak([v.title, ...v.captions], v.lang, flags.voice || info.voice);
  } catch (e) {
    console.warn(`! No ${englishName(v.lang)} voice this time: ${e.message.split('\n')[0]}`);
  }
}
await film({ spec, root, info, versions, blur: spec.blur, pictures: true, credit: info.brand?.made_with !== false, burn: flags['burn-captions'], headed: flags.headed });
