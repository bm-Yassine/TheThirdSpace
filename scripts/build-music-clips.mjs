#!/usr/bin/env node
/**
 * Builds the audio the built-in music library plays. macOS only (afconvert).
 *
 *   node scripts/build-music-clips.mjs
 *
 * The feed gives each activity six seconds, and the archive the tracks come
 * from can take ten to begin sending one. So the library ships its own copy:
 * one minute of each track, chosen as the minute with the most going on,
 * re-encoded small enough to start at once. The licences allow it — nothing
 * here is NoDerivatives — and the credit says it is an excerpt.
 *
 * Alongside the audio it writes lib/musicClips.json: where the liveliest six
 * seconds are, so a song sounds right before anyone has touched it, and the
 * shape of the sound, for the strip a host picks their own moment from.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public/music');
const CLIP = 60;
const MOMENT = 6;
const BARS = 60;
const BITRATE = 72000;

const sources = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/music-sources.json'), 'utf8'));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'clips-'));
fs.mkdirSync(OUT, { recursive: true });

/** 16-bit PCM out of a WAV file, whatever other chunks it carries. */
const readWav = (file) => {
  const bytes = fs.readFileSync(file);
  let at = 12;
  let format;
  while (at < bytes.length) {
    const id = bytes.toString('latin1', at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    if (id === 'fmt ') format = { channels: bytes.readUInt16LE(at + 10), rate: bytes.readUInt32LE(at + 12) };
    if (id === 'data') return { ...format, data: bytes.subarray(at + 8, at + 8 + size) };
    at += 8 + size + (size % 2);
  }
  throw new Error(`No audio in ${file}`);
};

const writeWav = (file, { channels, rate, data }) => {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8, 'latin1');
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(channels, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * channels * 2, 28);
  head.writeUInt16LE(channels * 2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36, 'latin1');
  head.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([head, data]));
};

/** Loudness of each slice of `seconds`, as RMS. */
const loudness = ({ channels, rate, data }, seconds) => {
  const step = Math.floor(rate * seconds) * channels * 2;
  const values = [];
  for (let from = 0; from + step <= data.length; from += step) {
    let sum = 0;
    let count = 0;
    // Every eighth frame is plenty to measure loudness by.
    for (let i = from; i < from + step; i += channels * 2 * 8) {
      const sample = data.readInt16LE(i) / 32768;
      sum += sample * sample;
      count += 1;
    }
    values.push(Math.sqrt(sum / count));
  }
  return values;
};

/** Start of the window of `width` values with the highest total. */
const busiest = (values, width) => {
  if (values.length <= width) return 0;
  let sum = values.slice(0, width).reduce((a, b) => a + b, 0);
  let best = sum;
  let at = 0;
  for (let i = width; i < values.length; i += 1) {
    sum += values[i] - values[i - width];
    if (sum > best) [best, at] = [sum, i - width + 1];
  }
  return at;
};

const decode = (from, to) => {
  execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16', from, to]);
  return readWav(to);
};

/** Fetches a track and cuts its liveliest minute. */
const build = async ({ id, url }) => {
  const source = path.join(work, `${id}.mp3`);
  const response = await fetch(url, { signal: AbortSignal.timeout(90_000) });
  if (!response.ok) throw new Error(`${id}: ${response.status}`);
  fs.writeFileSync(source, Buffer.from(await response.arrayBuffer()));

  const audio = decode(source, path.join(work, `${id}.wav`));
  const second = audio.rate * audio.channels * 2;
  const from = busiest(loudness(audio, 1), CLIP);
  const cut = path.join(work, `${id}-cut.wav`);
  writeWav(cut, { ...audio, data: audio.data.subarray(from * second, (from + CLIP) * second) });
  execFileSync('afconvert', [
    '-f', 'm4af', '-d', 'aac', '-b', String(BITRATE), cut, path.join(OUT, `${id}.m4a`),
  ]);
};

/** Where its best six seconds are, and what it looks like. */
const describe = ({ id }) => {
  const clip = decode(path.join(OUT, `${id}.m4a`), path.join(work, `${id}-final.wav`));
  const perSecond = loudness(clip, 1);
  const bars = loudness(clip, perSecond.length / BARS).slice(0, BARS);
  const [low, high] = [Math.min(...bars), Math.max(...bars)];
  return {
    seconds: perSecond.length,
    moment: busiest(perSecond, MOMENT),
    // One digit per bar, 1 to 9, stretched between its own quietest and
    // loudest: mastered music is so even that anything else is a flat line.
    shape: bars.map((value) => 1 + Math.round(((value - low) / (high - low || 1)) * 8)).join(''),
  };
};

// Only what is not there yet, so changing how a clip is described does not
// mean fetching it again. Delete public/music to start over.
const missing = sources.filter(({ id }) => !fs.existsSync(path.join(OUT, `${id}.m4a`)));
await Promise.all(missing.map(build));

const clips = Object.fromEntries(sources.map((source) => [source.id, describe(source)]));
for (const [id, { moment, shape }] of Object.entries(clips)) console.log(id.padEnd(46), String(moment).padStart(3), shape);

fs.writeFileSync(path.join(ROOT, 'lib/musicClips.json'), `${JSON.stringify(clips, null, 2)}\n`);
fs.rmSync(work, { recursive: true, force: true });
