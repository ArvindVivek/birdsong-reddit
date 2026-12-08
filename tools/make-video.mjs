// Turns the capture (test-results/video: frames, events, config) into docs/media/demo.mp4.
//   1. the frames, each held for the time it was on screen, become a silent 1920x1080 30 fps H.264 video;
//   2. the game's own clips are placed at the logged event times with ffmpeg, over music this script synthesizes
//      (so the music has no third-party source), faded in and out, then loudness-normalized to about -14 LUFS;
//   3. both are joined with AAC audio, and the facts are checked and printed (length, size, codecs, loudness).
// Generic: everything about a game is in the capture's config.json. Run it through `npm run video`.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUT = join(ROOT, 'test-results/video/');
const MEDIA = join(ROOT, 'docs/media/');
const SR = 44100;

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
  if (r.status !== 0) throw new Error(`${cmd} failed:\n${(r.stderr || '').split('\n').slice(-25).join('\n')}`);
  return r;
}
const ff = (args) => run('ffmpeg', ['-hide_banner', '-y', '-loglevel', 'error', ...args]);

// ---- music: a small bright loop, synthesized here ----
function synthMusic(seconds, { bpm, root, seed, mood }) {
  let s = seed >>> 0;
  const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x297a2d39) >>> 0) / 4294967296);
  const n = Math.floor(seconds * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const beat = 60 / bpm;
  const prog = { bright: [[0, 'M'], [9, 'm'], [5, 'M'], [7, 'M']], calm: [[0, 'M'], [5, 'M'], [9, 'm'], [7, 'M']], tense: [[9, 'm'], [5, 'M'], [0, 'M'], [7, 'M']] }[mood];
  const tri = { M: [0, 4, 7], m: [0, 3, 7] };
  const shape = [0, 1, 2, 1, 0, 2, 1, 2].map((k) => (rnd() < 0.2 ? (k + 1) % 3 : k));
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  function pluck(t0, midi, vel, pan) {
    const f = hz(midi);
    const i0 = Math.floor(t0 * SR);
    const len = Math.floor(0.9 * SR);
    for (let i = 0; i < len && i0 + i < n; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.004) * Math.exp(-t * 7.5);
      const v = (Math.sin(2 * Math.PI * f * t) + 0.38 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 6) + 0.12 * Math.sin(6 * Math.PI * f * t)) * env * vel;
      L[i0 + i] += v * (1 - pan);
      R[i0 + i] += v * (1 + pan);
    }
  }
  function bass(t0, midi, vel) {
    const f = hz(midi);
    const i0 = Math.floor(t0 * SR);
    const len = Math.floor(0.7 * beat * 2 * SR);
    for (let i = 0; i < len && i0 + i < n; i++) {
      const t = i / SR;
      const v = Math.sin(2 * Math.PI * f * t) * Math.min(1, t / 0.01) * Math.exp(-t * 3.2) * vel;
      L[i0 + i] += v; R[i0 + i] += v;
    }
  }
  function hat(t0, vel) {
    const i0 = Math.floor(t0 * SR);
    const len = Math.floor(0.03 * SR);
    let prev = 0;
    for (let i = 0; i < len && i0 + i < n; i++) {
      const x = rnd() * 2 - 1;
      const hp = x - prev; prev = x;
      const v = hp * Math.exp(-i / (0.008 * SR)) * vel;
      L[i0 + i] += v; R[i0 + i] += v;
    }
  }
  const bars = Math.ceil(seconds / (beat * 4));
  for (let b = 0; b < bars; b++) {
    const [off, q] = prog[b % 4];
    const base = 60 + root + off;
    for (let e = 0; e < 8; e++) {
      const t = b * 4 * beat + e * beat / 2;
      const tone = tri[q][shape[e]] + (e % 4 === 3 ? 12 : 0);
      pluck(t, base + tone + 12, e % 2 === 0 ? 0.20 : 0.13, e % 2 ? 0.25 : -0.25);
      if (e % 2) hat(t, 0.05);
    }
    bass(b * 4 * beat, base - 24, 0.34);
    bass(b * 4 * beat + 2 * beat, base - 24 + (q === 'm' ? 0 : 7), 0.26);
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = peak ? 0.6 / peak : 1;
  return wav(n, (i) => L[i] * g, (i) => R[i] * g);
}

// ---- music, the 'airy' style: soft sine and flute-like lines on a major pentatonic over a slow pad, no drums ----
// duck(t) is 0 to 1: the music's gain at t seconds, so it can fall silent under the game's own notes.
function synthAiry(seconds, { bpm, root, seed }, duck) {
  let s = seed >>> 0;
  const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x297a2d39) >>> 0) / 4294967296);
  const n = Math.floor(seconds * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const beat = 60 / bpm;
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  const PENTA = [0, 2, 4, 7, 9];
  // a pad chord every two bars: I, vi, IV, V, each voiced open (root, fifth, a ninth or sixth on top)
  const chords = [[0, 7, 14, 16], [-3, 4, 9, 12], [-7, 0, 7, 9], [-5, 2, 7, 11]];
  function pad(t0, dur, midi, vel, pan) {
    const f = hz(midi);
    const i0 = Math.floor(t0 * SR);
    const len = Math.floor((dur + 1.6) * SR);
    for (let i = 0; i < len && i0 + i < n; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 1.4) * (t > dur ? Math.exp(-(t - dur) * 2.2) : 1);
      const v = (Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * f * 1.003 * t)) * 0.5 * env * vel;
      L[i0 + i] += v * (1 - pan);
      R[i0 + i] += v * (1 + pan);
    }
  }
  // a breathy flute: slow attack, a vibrato that grows in, two soft overtones and a little filtered breath
  function flute(t0, dur, midi, vel, pan) {
    const f = hz(midi);
    const i0 = Math.floor(t0 * SR);
    const len = Math.floor((dur + 0.35) * SR);
    let ph = 0;
    let lp = 0;
    for (let i = 0; i < len && i0 + i < n; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.07) * (t > dur ? Math.exp(-(t - dur) * 12) : 1 - 0.15 * Math.min(1, t / dur));
      const vib = 1 + 0.004 * Math.min(1, Math.max(0, t - 0.12) / 0.3) * Math.sin(2 * Math.PI * 5.2 * t);
      ph += (2 * Math.PI * f * vib) / SR;
      lp += 0.06 * (rnd() * 2 - 1 - lp);
      const v = (Math.sin(ph) + 0.22 * Math.sin(2 * ph) + 0.07 * Math.sin(3 * ph) + 0.5 * lp) * env * vel;
      L[i0 + i] += v * (1 - pan);
      R[i0 + i] += v * (1 + pan);
    }
  }
  // a high sine chime on some downbeats, a bell with no strike
  function chime(t0, midi, vel, pan) {
    const f = hz(midi);
    const i0 = Math.floor(t0 * SR);
    const len = Math.floor(2.5 * SR);
    for (let i = 0; i < len && i0 + i < n; i++) {
      const t = i / SR;
      const v = (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 3)) * Math.min(1, t / 0.01) * Math.exp(-t * 1.6) * vel;
      L[i0 + i] += v * (1 - pan);
      R[i0 + i] += v * (1 + pan);
    }
  }
  const bars = Math.ceil(seconds / (beat * 4));
  let deg = 2;
  for (let b = 0; b < bars; b += 2) {
    const ch = chords[(b / 2) % 4];
    ch.forEach((c, k) => pad(b * 4 * beat, 8 * beat, 48 + root + c + 12, 0.09, (k - 1.5) * 0.25));
  }
  for (let b = 0; b < bars; b++) {
    if (b % 2 === 0) chime(b * 4 * beat, 84 + root + PENTA[Math.floor(rnd() * 5)], 0.05, rnd() - 0.5);
    // a two-bar phrase sung, then two bars of rest, so it breathes
    if (b % 4 >= 2) continue;
    let t = b * 4 * beat;
    const stop = (b + 1) * 4 * beat;
    while (t < stop - 0.01) {
      const len = rnd() < 0.55 ? beat : rnd() < 0.5 ? beat / 2 : beat * 2;
      deg = Math.max(0, Math.min(9, deg + [-2, -1, -1, 1, 1, 2, 0][Math.floor(rnd() * 7)]));
      const midi = 72 + root + 12 * Math.floor(deg / 5) + PENTA[deg % 5] - 12;
      if (rnd() > 0.12) flute(t, Math.min(len, stop - t) * 0.92, midi, 0.16, 0.15);
      t += len;
    }
  }
  // a soft stereo echo, three-quarters of a beat each way
  const d = Math.floor(beat * 0.75 * SR);
  for (let i = d; i < n; i++) {
    L[i] += 0.32 * R[i - d];
    R[i] += 0.32 * L[i - d];
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = peak ? 0.6 / peak : 1;
  return wav(n, (i) => duck(i / SR) * L[i] * g, (i) => duck(i / SR) * R[i] * g);
}

function wav(n, left, right) {
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left(i))) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right(i))) * 32767), 46 + i * 4);
  }
  return buf;
}

// ---- main ----
const cfg = JSON.parse(readFileSync(join(OUT, 'config.json'), 'utf8'));
const { t0, end, frames } = JSON.parse(readFileSync(join(OUT, 'frames.json'), 'utf8'));
const raw = JSON.parse(readFileSync(join(OUT, 'events.json'), 'utf8'));
// jump cuts: what happened inside a cut is left out of the picture and the sound, and everything after moves up
const cuts = raw.cuts ?? [];
const inCut = (t) => cuts.some((c) => t >= c.from && t <= c.to);
const mapT = (t) => t - cuts.reduce((sum, c) => sum + (t >= c.to ? c.to - c.from : t > c.from ? t - c.from : 0), 0);
const events = raw.events.filter((e) => !inCut(e.t)).map((e) => ({ ...e, t: mapT(e.t) }));
const beats = raw.beats.map((b) => ({ ...b, t: mapT(b.t) }));
const duration = mapT(end - t0);
mkdirSync(MEDIA, { recursive: true });
mkdirSync(join(OUT, 'sfx'), { recursive: true });

// 1. the silent video: each frame is held until the next one arrived
const kept = frames.filter((f) => !inCut(f.ts - t0)).map((f) => ({ file: f.file, t: mapT(f.ts - t0) }));
const list = kept.map((f, i) => {
  const next = i + 1 < kept.length ? kept[i + 1].t : duration;
  return `file '${join(OUT, f.file)}'\nduration ${Math.max(0.001, next - f.t).toFixed(4)}`;
});
list.push(`file '${join(OUT, kept.at(-1).file)}'`);
writeFileSync(join(OUT, 'list.txt'), list.join('\n') + '\n');
ff(['-f', 'concat', '-safe', '0', '-i', join(OUT, 'list.txt'), '-vf', 'fps=30,scale=1920:1080:flags=lanczos,format=yuv420p',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-maxrate', '6M', '-bufsize', '12M', '-movflags', '+faststart', join(OUT, 'silent.mp4')]);

// 2. the sound: the game's clips at the logged times, over the music
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(join(ROOT, cfg.soundsFile), 'utf8'), sandbox);
const sounds = sandbox.window.SOUNDS;
const used = new Set();
const turn = {};
const placed = [];
for (const ev of events) {
  const rule = cfg.sfx[ev.type];
  if (!rule) continue;
  for (const r of Array.isArray(rule) ? rule : [rule]) {
    turn[ev.type] = (turn[ev.type] ?? -1) + 1;
    const name = r.files[turn[ev.type] % r.files.length];
    used.add(name);
    placed.push({ name, at: ev.t + (r.delay ?? 0), volume: r.volume, semi: (r.semi ?? 0) + (ev.data?.semi ?? 0), type: ev.type });
  }
}
// The game's own sounds, as it played them (cfg.gameSound): each at its moment, volume and pitch, and cut where the
// game stopped it. A sound stopped before it began (a note of a tune that was cut short) never sounded, so it is left out.
if (cfg.gameSound) {
  const stops = events.filter((e) => e.type === 'stop');
  for (const ev of events) {
    if (ev.type !== 'sound' || !sounds[ev.data.name]) continue;
    const stop = stops.find((s) => s.data.seq > ev.data.seq && (s.data.name === '*' || s.data.name === ev.data.name));
    if (stop && stop.t <= ev.t) continue;
    used.add(ev.data.name);
    placed.push({ name: ev.data.name, at: ev.t + (cfg.gameSound.lag ?? 0), volume: ev.data.vol * cfg.gameSound.gain, semi: ev.data.semi, type: 'game', until: stop ? stop.t - ev.t : null });
  }
  placed.sort((a, b) => a.at - b.at);
}
for (const name of used) writeFileSync(join(OUT, `sfx/${name}.wav`), Buffer.from(sounds[name].split(',')[1], 'base64'));
const total = duration + 0.4;
// the music falls fully silent under the sounds named in cfg.duck: from `before` s ahead of each to `after` s past it,
// with quarter-second slopes outside those spans
const ducks = [];
if (cfg.duck) {
  for (const p of placed.filter((q) => cfg.duck.names.includes(q.name))) {
    const span = [p.at - cfg.duck.before, p.at + cfg.duck.after];
    const last = ducks.at(-1);
    if (last && span[0] <= last[1]) last[1] = Math.max(last[1], span[1]);
    else ducks.push(span);
  }
}
const RAMP = 0.25;
const duck = (t) => ducks.reduce((g, [a, b]) => Math.min(g, t >= a && t <= b ? 0 : t < a ? Math.min(1, (a - t) / RAMP) : Math.min(1, (t - b) / RAMP)), 1);
writeFileSync(join(OUT, 'ducks.json'), JSON.stringify(ducks.map(([a, b]) => [+a.toFixed(2), +b.toFixed(2)])));
writeFileSync(join(OUT, 'music.wav'), cfg.music.style === 'airy' ? synthAiry(total + 1, cfg.music, duck) : synthMusic(total + 1, cfg.music));
writeFileSync(join(OUT, 'sfx-placed.json'), JSON.stringify(placed, null, 1));

const names = [...used];
const inputs = ['-i', join(OUT, 'music.wav'), ...names.flatMap((n) => ['-i', join(OUT, `sfx/${n}.wav`)])];
const uses = Object.fromEntries(names.map((n) => [n, placed.filter((p) => p.name === n).length]));
const graph = [];
names.forEach((n, i) => {
  const k = uses[n];
  graph.push(`[${i + 1}:a]asplit=${k}${Array.from({ length: k }, (_, j) => `[${n}_${j}]`).join('')}`);
});
const seen = {};
const labels = [];
placed.forEach((p, j) => {
  const idx = (seen[p.name] = (seen[p.name] ?? -1) + 1);
  const pitch = p.semi ? `asetrate=${Math.round(SR * 2 ** (p.semi / 12))},aresample=${SR},` : '';
  const ms = Math.max(0, Math.round(p.at * 1000));
  const cut = p.until ? `atrim=duration=${(p.until + 0.06).toFixed(3)},afade=t=out:st=${p.until.toFixed(3)}:d=0.06,` : '';
  graph.push(`[${p.name}_${idx}]aformat=sample_rates=${SR}:channel_layouts=stereo,${pitch}${cut}volume=${p.volume},adelay=${ms}|${ms}[s${j}]`);
  labels.push(`[s${j}]`);
});
graph.push(`[0:a]atrim=duration=${total.toFixed(3)},afade=t=in:st=0:d=1.5,afade=t=out:st=${(total - 2.5).toFixed(3)}:d=2.5,volume=${cfg.music.level ?? 0.2}[m]`);
graph.push(`[m]${labels.join('')}amix=inputs=${labels.length + 1}:normalize=0:duration=first,atrim=duration=${total.toFixed(3)}[mix]`);
ff([...inputs, '-filter_complex', graph.join(';'), '-map', '[mix]', '-c:a', 'pcm_s16le', join(OUT, 'raw-mix.wav')]);
// the clips alone, for checking that each lands on its event (see docs/media/CREDITS.md and the notes in CLAUDE.md)
ff([...inputs, '-filter_complex', [...graph.slice(0, -2), `${labels.join('')}amix=inputs=${labels.length}:normalize=0,atrim=duration=${total.toFixed(3)}[mix]`].join(';'), '-map', '[mix]', '-c:a', 'pcm_s16le', join(OUT, 'sfx-stem.wav')]);

// placement check: each clip that stands alone (no other clip still sounding: short clips ring 0.4 s, long ones 2.5 s)
// must start in the stem where it was logged. The onset is the first sample above a small threshold.
{
  const pcm = run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', join(OUT, 'sfx-stem.wav'), '-ac', '1', '-f', 'f32le', '-'], { encoding: 'buffer' }).stdout;
  const x = new Float32Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length / 4));
  const offs = [];
  placed.forEach((p, i) => {
    const ring = (q) => Math.min(q.until ?? 9, sounds[q.name].length > 200000 ? 2.5 : 0.4);
    if (placed.some((q, j) => j !== i && q.at <= p.at && p.at - q.at < ring(q))) return;
    const from = Math.max(0, Math.floor((p.at - 0.05) * SR));
    for (let k = from; k < Math.min(x.length, from + 0.3 * SR); k++) if (Math.abs(x[k]) > 0.01) return void offs.push(k / SR - p.at);
  });
  const worst = offs.reduce((m, o) => Math.max(m, Math.abs(o)), 0);
  console.log(`placement: ${offs.length} lone clips, worst onset ${(worst * 1000).toFixed(1)} ms from its logged time`);
}

// loudness: measure, then apply the measured values (two-pass loudnorm), to about -14 LUFS with a limiter near -3 dBFS so the AAC encode stays under -1
const target = 'I=-12.6:TP=-2.5:LRA=11';
const probe = run('ffmpeg', ['-hide_banner', '-nostats', '-i', join(OUT, 'raw-mix.wav'), '-af', `loudnorm=${target}:print_format=json`, '-f', 'null', '-']).stderr;
const m = JSON.parse(probe.slice(probe.lastIndexOf('{'), probe.lastIndexOf('}') + 1));
ff(['-i', join(OUT, 'raw-mix.wav'), '-af',
  `loudnorm=${target}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,alimiter=limit=0.55:level=false,aresample=${SR}`,
  '-c:a', 'pcm_s16le', join(OUT, 'mix.wav')]);

// 3. the joined file
const outFile = join(MEDIA, 'demo.mp4');
ff(['-i', join(OUT, 'silent.mp4'), '-i', join(OUT, 'mix.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', outFile]);

// ---- the facts ----
const info = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', outFile]).stdout);
const v = info.streams.find((x) => x.codec_type === 'video');
const a = info.streams.find((x) => x.codec_type === 'audio');
const loud = run('ffmpeg', ['-hide_banner', '-nostats', '-i', outFile, '-af', 'ebur128=peak=true', '-f', 'null', '-']).stderr;
const sum = loud.slice(loud.lastIndexOf('Summary:'));
const grab = (re) => (re.exec(sum) ?? [])[1];
const mb = (statSync(outFile).size / 1e6).toFixed(1);
const facts = {
  duration: Number(info.format.duration).toFixed(1), size_mb: mb, video: `${v.codec_name} ${v.width}x${v.height} ${v.avg_frame_rate}`, audio: `${a.codec_name} ${a.sample_rate} Hz`,
  integrated_lufs: grab(/I:\s+(-?[\d.]+) LUFS/),
  true_peak_dbfs: grab(/Peak:\s+(-?[\d.]+) dBFS/),
};
console.log(JSON.stringify(facts, null, 1));
writeFileSync(join(OUT, 'facts.json'), JSON.stringify(facts, null, 1));

// ---- contact sheet: one frame in each beat ----
const picks = beats.map((b, i) => ({ name: b.name, t: Math.min(b.t + b.sample, (beats[i + 1]?.t ?? duration) - 0.3, duration - 0.2) }));
picks.forEach((p, i) => ff(['-ss', p.t.toFixed(2), '-i', outFile, '-frames:v', '1', '-q:v', '2', join(OUT, `beat${String(i).padStart(2, '0')}.jpg`)]));
const cols = 3;
ff(['-framerate', '1', '-i', join(OUT, 'beat%02d.jpg'), '-vf', `scale=640:360,tile=${cols}x${Math.ceil(picks.length / cols)}`, '-frames:v', '1', '-q:v', '2', join(OUT, 'contact-sheet.jpg')]);
console.log(`contact sheet: ${join(OUT, 'contact-sheet.jpg')} (${picks.map((p) => `${p.name}@${p.t.toFixed(1)}s`).join(', ')})`);

// ---- the words that go with it ----
writeFileSync(join(MEDIA, 'YOUTUBE.md'),
  `# YouTube\n\n**Title** (under 100 characters)\n\n${cfg.youtube.title}\n\n**Description**\n\n${cfg.youtube.description}\n\n**Tags**\n\n${cfg.youtube.tags.join(', ')}\n\n**File:** demo.mp4 (${facts.duration} s, ${mb} MB, ${facts.video}, ${facts.audio}, ${facts.integrated_lufs} LUFS)\n`);
writeFileSync(join(MEDIA, 'CREDITS.md'),
  `# Video credits\n\n- **Music:** synthesized by \`tools/make-video.mjs\` (its ${cfg.music.style === 'airy' ? '\`synthAiry\`; soft sine pads and a flute-like pentatonic line' : `\`synthMusic\`; ${cfg.music.mood}`}, ${cfg.music.bpm} bpm, seed ${cfg.music.seed}). Our own work, no third-party source and no license to carry.\n- **Sound effects:** ${cfg.sfxCredit}\n- **Art, fonts and the game:** the game's own, with the credits in docs/ASSET-CREDITS.md. The feed page is drawn for this video and uses no logo, mascot or wordmark of Reddit.\n`);
