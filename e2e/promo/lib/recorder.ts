import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { CDPSession, Page } from '@playwright/test';

/** Working directory for frames and scene clips (git-ignored; override with PROMO_WORK). */
export const WORK_DIR = process.env.PROMO_WORK ?? path.join(__dirname, '..', '.work');
export const FFMPEG = process.env.FFMPEG ?? '/tmp/vtools/node_modules/ffmpeg-static/ffmpeg';
export const FPS = 30;
export const SIZE = { width: 1920, height: 1080 };

export interface SceneInfo { name: string; file: string; durationSec: number; frames: number }

/**
 * High-quality screen recorder: Chrome DevTools `Page.startScreencast` (JPEG q92 frames with timestamps) instead of Playwright's
 * low-bitrate VP8 video. Frames are written to disk and re-timed into a constant 30 fps H.264 clip when the scene ends,
 * so a static page costs nothing and the picture stays crisp. Each scene leaves `<name>.mp4` + `<name>.json` in WORK_DIR/scenes.
 */
export class Recorder {
  private cdp: CDPSession | null = null;
  private frames: { file: string; ts: number }[] = [];
  private dir = '';
  private current = '';

  constructor() { fs.mkdirSync(path.join(WORK_DIR, 'scenes'), { recursive: true }); }

  async start(page: Page, name: string): Promise<void> {
    if (this.cdp) throw new Error(`recorder already running (${this.current})`);
    this.current = name;
    this.dir = path.join(WORK_DIR, 'frames', name);
    fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(this.dir, { recursive: true });
    this.frames = [];
    const cdp = await page.context().newCDPSession(page);
    this.cdp = cdp;
    let n = 0;
    cdp.on('Page.screencastFrame', (ev: any) => {
      const file = path.join(this.dir, `${String(n++).padStart(6, '0')}.jpg`);
      fs.writeFileSync(file, Buffer.from(ev.data, 'base64'));
      this.frames.push({ file, ts: ev.metadata.timestamp });
      cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => undefined);
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: SIZE.width, maxHeight: SIZE.height, everyNthFrame: 1 });
    // The screencast only emits frames when pixels change: nudge a repaint so the first frame arrives immediately.
    await page.evaluate(() => { document.documentElement.style.outline = '0.01px solid transparent'; requestAnimationFrame(() => { document.documentElement.style.outline = ''; }); }).catch(() => undefined);
  }

  /** Stops, encodes the scene clip (constant 30 fps, near-lossless) and returns its info. */
  async stop(): Promise<SceneInfo> {
    const cdp = this.cdp;
    if (!cdp) throw new Error('recorder not running');
    const endedAt = Date.now() / 1000;
    await cdp.send('Page.stopScreencast').catch(() => undefined);
    await cdp.detach().catch(() => undefined);
    this.cdp = null;
    const frames = this.frames;
    if (frames.length === 0) throw new Error(`no frames captured for ${this.current}`);
    const list: string[] = [];
    for (let i = 0; i < frames.length; i++) {
      const next = i + 1 < frames.length ? frames[i + 1].ts : Math.max(frames[i].ts + 1 / FPS, endedAt);
      list.push(`file '${frames[i].file}'`, `duration ${Math.max(1 / 240, next - frames[i].ts).toFixed(5)}`);
    }
    list.push(`file '${frames[frames.length - 1].file}'`);
    const listFile = path.join(this.dir, 'list.txt');
    fs.writeFileSync(listFile, list.join('\n'));
    const out = path.join(WORK_DIR, 'scenes', `${this.current}.mp4`);
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile,
      '-vf', `fps=${FPS},scale=${SIZE.width}:${SIZE.height}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-r', String(FPS), '-an', out]);
    const durationSec = Math.max(0, Math.max(endedAt, frames[frames.length - 1].ts) - frames[0].ts);
    const info: SceneInfo = { name: this.current, file: out, durationSec, frames: frames.length };
    fs.writeFileSync(path.join(WORK_DIR, 'scenes', `${this.current}.json`), JSON.stringify(info));
    fs.rmSync(this.dir, { recursive: true, force: true });
    console.log(`[promo] scene ${info.name}: ${durationSec.toFixed(1)} s, ${frames.length} frames`);
    return info;
  }
}
