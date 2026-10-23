// Stitches the scene clips recorded by presentation.promo.spec.ts into docs/delivery/videos/presentation.mp4:
// constant 30 fps, 1920x1080, H.264 yuv420p, crossfades (xfade) between scenes, fade in/out, faststart. No audio.
// `speed` = mild time-lapse of the busy scenes (typing, scrolling) to keep the film tight.
// Usage: FFMPEG=/path/to/ffmpeg node e2e/promo/render.mjs   (after `npm run promo -w @leiloes/e2e`)
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const WORK = process.env.PROMO_WORK ?? path.join(here, '.work');
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const OUT = path.resolve(here, '..', '..', 'docs', 'delivery', 'videos', 'presentation.mp4');
const CRF = process.env.PROMO_CRF ?? '20';

/** Film order and the transition INTO each scene (seconds, ffmpeg xfade name). */
const SCENES = [
  { name: '00-intro', label: 'Intro card' },
  { name: '01-showcase', speed: 1.2, label: 'Public showcase', into: ['fadeblack', 0.9] },
  { name: '02-signup-wallet', speed: 1.25, label: 'Sign up and deposit', into: ['fade', 0.7] },
  { name: '03-live-room', speed: 1.2, label: 'Live room: bid, outbid, win back, anti-sniping', into: ['fade', 0.7] },
  { name: '04-auctioneer', speed: 1.2, label: 'Auctioneer: Scryfall search, scheduled lot, panel', into: ['fade', 0.7] },
  { name: '05-settlement', label: 'Settlement, you won, receipt', into: ['fade', 0.7] },
  { name: '06-audit', speed: 1.08, label: 'Audit intact, tampering, TAMPERED', into: ['fade', 0.7] },
  { name: '07-language-theme', speed: 1.2, label: 'Language and dark mode', into: ['fade', 0.7] },
  { name: '08-montage', label: 'Quality montage', into: ['fadeblack', 0.9] },
  { name: '09-outro', label: 'Outro card', into: ['fade', 0.8] },
];

function duration(file) {
  const r = spawnSync(FFMPEG, ['-i', file], { encoding: 'utf8' });
  const m = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(r.stderr);
  if (!m) throw new Error(`cannot read duration of ${file}`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

const only = process.env.PROMO_ONLY ? process.env.PROMO_ONLY.split(',') : null;
const clips = SCENES.filter((s) => !only || only.includes(s.name)).map((s) => {
  const file = path.join(WORK, 'scenes', `${s.name}.mp4`);
  if (!fs.existsSync(file)) throw new Error(`missing scene clip ${file}: run \`npm run promo -w @leiloes/e2e\` first`);
  return { ...s, file, speed: s.speed ?? 1, dur: duration(file) / (s.speed ?? 1) };
});

const FPS = 30;
let filter = clips.map((c, i) => `[${i}:v]setpts=(PTS-STARTPTS)/${c.speed},fps=${FPS},scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=tv:out_range=tv:flags=accurate_rnd,format=yuv420p[c${i}]`).join(';');
let last = 'c0';
let starts = [0];
let len = clips[0].dur;
for (let i = 1; i < clips.length; i++) {
  const [kind, t] = clips[i].into ?? ['fade', 0.7];
  const offset = len - t;
  filter += `;[${last}][c${i}]xfade=transition=${kind}:duration=${t}:offset=${offset.toFixed(3)}[x${i}]`;
  starts.push(offset);
  len = offset + clips[i].dur;
  last = `x${i}`;
}
filter += `;[${last}]fade=t=in:st=0:d=0.5,fade=t=out:st=${(len - 0.9).toFixed(3)}:d=0.9,format=yuv420p[out]`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const args = ['-y', '-hide_banner', '-loglevel', 'error', '-stats', ...clips.flatMap((c) => ['-i', c.file]), '-filter_complex', filter, '-map', '[out]',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', CRF, '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-r', String(FPS), '-movflags', '+faststart', '-an', OUT];
console.log(`[render] ${clips.length} scenes, ${len.toFixed(1)} s -> ${OUT}`);
execFileSync(FFMPEG, args, { stdio: 'inherit' });

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
console.log('\nTimeline (scene start in the final video):');
clips.forEach((c, i) => console.log(`  ${mmss(starts[i])}  ${c.name}  ${c.label}  (${c.dur.toFixed(1)} s, x${c.speed})`));
console.log(`  total ${mmss(len)} (${len.toFixed(1)} s)`);
fs.writeFileSync(path.join(WORK, 'timeline.json'), JSON.stringify({ total: len, scenes: clips.map((c, i) => ({ name: c.name, label: c.label, start: starts[i], clip: c.dur })) }, null, 2));
