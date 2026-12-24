#!/usr/bin/env node
// Records a short video of one task on the real website, with a pointer and captions.
//
//   node record.mjs handover/walkthroughs/change-hours.json [--headed]
//
// Output in handover/videos: <key>.mp4, <key>.jpg and a line in videos.json. The free skill makes 2 videos for each client.
// Uses the log-in saved by `inspect.mjs --login`, if there is one. How to write a walkthrough: references/video.md.

import fs from 'node:fs';
import path from 'node:path';
import { die, HUB, parseArgs } from './lib.mjs';
import { film, readWalkthrough } from './film.mjs';
import { wordsIn } from './words.mjs';

const FREE_VIDEOS = 2;
const { flags, rest } = parseArgs(process.argv.slice(2));
if (rest.length !== 1) die('Usage: node record.mjs handover/walkthroughs/<key>.json');
const { spec, root, info } = readWalkthrough(rest[0]);

const folder = path.join(root, 'videos');
const others = fs.existsSync(folder) ? fs.readdirSync(folder).filter((f) => f.endsWith('.mp4') && f !== `${spec.key}.mp4`).map((f) => f.slice(0, -4)) : [];
if (others.length >= FREE_VIDEOS) {
  die(`This handover has its ${FREE_VIDEOS} free videos already: ${others.join(' and ')}. Recording one of those again is fine.
  For this one instead, ask the user which video may go, delete its .mp4 in ${path.relative(process.cwd(), folder) || folder} and run this again.
  Client Handover Pro makes a video for every task, with a voice: ${HUB}/index.php#skills`);
}
if (spec.blur?.length) die(`"blur" is part of Client Handover Pro. Without it, record with made-up names and orders, or a page that doesn't show any. Then take "blur" out of ${rest[0]}.`);

const lang = info.language || 'en';
await film({ spec, root, info, headed: flags.headed, versions: [{ key: spec.key, lang, title: spec.title || spec.key, description: spec.description, captions: spec.steps.map((s) => s.caption || ''), words: wordsIn(lang, info), speech: null }] });
