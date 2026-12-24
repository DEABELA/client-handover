// The voice for the videos. It runs on this computer: nothing is sent anywhere, and there's nothing to pay for each video.
//
// English:            Kokoro, through the kokoro-js package (Apache 2.0). The first run downloads about 90 MB.
// 30 other languages: Supertonic 3 by Supertone (OpenRAIL-M license, https://huggingface.co/Supertone/supertonic-3).
//                     The first run downloads about 400 MB to .client-handover/voice in the home folder. Its license asks that
//                     people can tell the voice is computer-made, so the end card says so.

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

export const SPOKEN = 'en ko ja ar bg cs da de el es et fi fr hi hr hu id it lt lv nl pl pt ro ru sk sl sv tr uk vi'.split(' ');
export const speaks = (lang) => SPOKEN.includes(base(lang));
const base = (code) => String(code || 'en').toLowerCase().split('-')[0];

/**
 * Says every text in one language: { rate, clips: Map(text => Float32Array), notice }. Null when there's no voice for it.
 * voice: a name for every language, or one for each: {"en": "af_heart", "es": "F2"}
 */
export async function speak(texts, lang, voice) {
  const code = base(lang);
  if (!SPOKEN.includes(code)) return null;
  const wanted = voice && typeof voice === 'object' ? voice[lang] || voice[code] : voice;
  const name = String(wanted || '');
  const all = [...new Set(texts.filter(Boolean))];
  return code === 'en' && !/^[FM][1-5]$/.test(name) ? withKokoro(all, name) : withSupertonic(all, code, /^[FM][1-5]$/.test(name) ? name : 'F1');
}

/** Loads a package from the project you're in or next to this script. `through`: packages that bring it along. */
async function load(name, through = []) {
  for (const start of [process.cwd(), import.meta.dirname]) {
    let from = path.join(start, 'package.json');
    try {
      for (const step of through) from = createRequire(from).resolve(step);
      const mod = await import(pathToFileURL(createRequire(from).resolve(name)).href);
      return mod.default && Object.keys(mod).length === 1 ? mod.default : { ...mod.default, ...mod };
    } catch (e) {
      if (!['MODULE_NOT_FOUND', 'ERR_MODULE_NOT_FOUND', 'ERR_PACKAGE_PATH_NOT_EXPORTED'].includes(e.code)) throw e;
    }
  }
  return null;
}

// ---------- English ----------

async function withKokoro(texts, name) {
  // The package adds its own error handlers, which print its whole source when a recording fails. Take them off again.
  const events = ['uncaughtException', 'unhandledRejection'];
  const before = events.map((event) => process.listeners(event));
  const kokoro = await load('kokoro-js');
  events.forEach((event, i) => process.listeners(event).filter((l) => !before[i].includes(l)).forEach((l) => process.off(event, l)));
  if (!kokoro?.KokoroTTS) throw new Error('kokoro-js is not installed');
  console.log('  Making the voice (the first run downloads about 90 MB)…');
  const tts = await kokoro.KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
  const clips = new Map();
  let rate = 24000;
  for (const text of texts) {
    const a = await tts.generate(text, { voice: name || 'af_heart' });
    rate = a.sampling_rate;
    clips.set(text, a.audio);
  }
  return { rate, clips, notice: false };
}

// ---------- The other languages ----------

// One fixed version, and what each file has to be. A file that's anything else isn't used.
const FROM = 'https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/';
const FILES = {
  'onnx/duration_predictor.onnx': [3700147, 'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db'],
  'onnx/text_encoder.onnx': [36416150, 'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff'],
  'onnx/vector_estimator.onnx': [256534781, '883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c'],
  'onnx/vocoder.onnx': [101424195, '085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba'],
  'onnx/unicode_indexer.json': [277676, 'git:3aaf4d33024aff0be455633c24b3636b3a810150'],
  'voice_styles/F1.json': [292046, 'git:421365f307ed1535d8da16845031d0e9fa3e60c5'],
  'voice_styles/F2.json': [292423, 'git:b09a3a433df8a4856d1d7d64736a56ddf37a4ea3'],
  'voice_styles/F3.json': [290794, 'git:a366f94c77c4b440404071f1a52bed3ccf83a5ff'],
  'voice_styles/F4.json': [291808, 'git:39c78a52795320c6101b7eaf984c0e2352fbdc18'],
  'voice_styles/F5.json': [291479, 'git:06983f8816ad00a8eeb7efd37a33d457587e16f8'],
  'voice_styles/M1.json': [291748, 'git:bddfff85a7c4c140c11620bd7005d86681dccdac'],
  'voice_styles/M2.json': [292055, 'git:602ff6c4d6d48cdb71c37461f7c175d71fe8b34b'],
  'voice_styles/M3.json': [290198, 'git:000b60436b77619b933fdc33628ad737595e6794'],
  'voice_styles/M4.json': [291522, 'git:aae253ae81185fa06a6469c3f1cdff04ed121ddf'],
  'voice_styles/M5.json': [291469, 'git:0536b252698830f8536c077edcb94e1ce4768ab6'],
};
const RATE = 44100;
const CHUNK = 3072;   // samples in one step of the sound model
const CHANNELS = 144;
const STEPS = 8;      // more is a little better and slower

export async function fetchFile(name, folder, from = FROM, [size, sum] = FILES[name]) {
  const file = path.join(folder, ...name.split('/'));
  if (fs.existsSync(file) && fs.statSync(file).size === size) return file; // it was checked when it came in
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const res = await fetch(from + name);
  if (!res.ok) throw new Error(`the voice couldn't be downloaded (HTTP ${res.status})`);
  const part = `${file}.${process.pid}.part`;
  const hash = crypto.createHash(sum.startsWith('git:') ? 'sha1' : 'sha256');
  if (sum.startsWith('git:')) hash.update(`blob ${size}\0`);
  const out = fs.createWriteStream(part);
  try {
    for await (const piece of res.body) {
      hash.update(piece);
      if (!out.write(piece)) await new Promise((go) => { out.once('drain', go); });
    }
    await new Promise((go, no) => { out.end((e) => (e ? no(e) : go())); });
    if (fs.statSync(part).size !== size || hash.digest('hex') !== sum.replace('git:', '')) throw new Error('the voice file that arrived isn\'t the right one');
    fs.renameSync(part, file);
  } finally {
    out.destroy();
    fs.rmSync(part, { force: true });
  }
  return file;
}

/** The text the way the model reads it. */
export function tidy(text, lang) {
  let s = text.normalize('NFKD').replace(/[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u2600-\u27BF♥☆♡©\\]/gu, '')
    .replace(/[–‑—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’´`]/g, "'").replace(/[_[\]|/#→←]/g, ' ').replace(/@/g, ' at ')
    .replace(/\s+([,.!?;:])/g, '$1').replace(/\s+/g, ' ').trim();
  if (!/[.!?;:,'")\]}…。」』】〉》›»]$/.test(s)) s += '.';
  return `<${lang}>${s}</${lang}>`;
}

let engine = null;
async function supertonic() {
  if (engine) return engine;
  const ort = await load('onnxruntime-node') || await load('onnxruntime-node', ['kokoro-js', '@huggingface/transformers']);
  if (!ort?.InferenceSession) throw new Error('kokoro-js is not installed');
  const folder = path.join(os.homedir(), '.client-handover', 'voice', 'supertonic-3');
  const missing = Object.keys(FILES).filter((f) => f.startsWith('onnx/') && !fs.existsSync(path.join(folder, f)));
  if (missing.length) console.log('  Getting the voice for other languages. It\'s about 400 MB, once for this computer…');
  const names = ['duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder'];
  const files = [];
  for (const n of [...names.map((x) => `onnx/${x}.onnx`), 'onnx/unicode_indexer.json']) files.push(await fetchFile(n, folder));
  const [length, encoder, shape, sound] = await Promise.all(files.slice(0, 4).map((f) => ort.InferenceSession.create(f)));
  engine = { ort, folder, length, encoder, shape, sound, ids: JSON.parse(fs.readFileSync(files[4], 'utf8')) };
  return engine;
}

async function withSupertonic(texts, lang, name) {
  const { ort, folder, length, encoder, shape, sound, ids } = await supertonic();
  console.log(`  Making the voice (${lang})…`);
  const numbers = (data, dims) => new ort.Tensor('float32', data instanceof Float32Array ? data : Float32Array.from(data), dims);
  const style = JSON.parse(fs.readFileSync(await fetchFile(`voice_styles/${name}.json`, folder), 'utf8'));
  const [style_ttl, style_dp] = ['style_ttl', 'style_dp'].map((k) => numbers(style[k].data.flat(Infinity), style[k].dims));
  const clips = new Map();
  for (const text of texts) {
    const letters = Array.from(tidy(text, lang), (c) => ids[c.charCodeAt(0)]).filter((id) => id >= 0);
    const text_ids = new ort.Tensor('int64', BigInt64Array.from(letters, BigInt), [1, letters.length]);
    const text_mask = numbers(new Float32Array(letters.length).fill(1), [1, 1, letters.length]);
    const seconds = Number((await length.run({ text_ids, style_dp, text_mask })).duration.data[0]);
    const { text_emb } = await encoder.run({ text_ids, style_ttl, text_mask });
    const samples = Math.floor(seconds * RATE);
    const n = Math.ceil(samples / CHUNK);
    let wave = Float32Array.from({ length: CHANNELS * n }, () => Math.sqrt(-2 * Math.log(Math.max(1e-10, Math.random()))) * Math.cos(2 * Math.PI * Math.random()));
    const latent_mask = numbers(new Float32Array(n).fill(1), [1, 1, n]);
    for (let step = 0; step < STEPS; step++) {
      const next = await shape.run({ noisy_latent: numbers(wave, [1, CHANNELS, n]), text_emb, style_ttl, text_mask, latent_mask, total_step: numbers([STEPS], [1]), current_step: numbers([step], [1]) });
      wave = Float32Array.from(next.denoised_latent.data);
    }
    const { wav_tts } = await sound.run({ latent: numbers(wave, [1, CHANNELS, n]) });
    clips.set(text, Float32Array.from(wav_tts.data).slice(0, samples));
  }
  return { rate: RATE, clips, notice: true };
}
