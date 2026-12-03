import type { Locator, Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pasteText } from './paste';
import { clickHere, glideToPoint, startRecording, type Recording } from './recorder';

interface Beat {
  name: string;
  kind: 'mark' | 'glide' | 'click' | 'hold' | 'type' | 'paste' | 'key' | 'scroll';
  abs: number;
  note?: string;
  durationMs?: number;
}

export class Take {
  private recording: Recording | null = null;
  private beats: Beat[] = [];
  private firstGlide: number | null = null;
  private last = { x: 0, y: 0 };
  readonly scale: number;

  constructor(
    readonly page: Page,
    readonly id: string,
    readonly dir: string | null
  ) {
    this.scale = dir ? 1 : 0.12;
  }

  async begin(): Promise<void> {
    if (this.dir) {
      mkdirSync(this.dir, { recursive: true });
      this.recording = await startRecording(this.page, this.dir);
    }
    this.beats = [];
    this.firstGlide = null;
  }

  mark(name: string, note = ''): void {
    this.beats.push({ name, kind: 'mark', abs: Date.now() / 1000, note });
  }

  async hold(ms: number, name = 'hold'): Promise<void> {
    this.beats.push({ name, kind: 'hold', abs: Date.now() / 1000, durationMs: ms });
    await this.page.waitForTimeout(ms * this.scale);
  }

  private async centre(target: Locator): Promise<{ x: number; y: number }> {
    await target.waitFor({ state: 'visible', timeout: 20_000 });
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    if (!box) throw new Error(`no box for ${target.toString()}`);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  async glide(target: Locator, name: string, ms = 1000): Promise<void> {
    const { x, y } = await this.centre(target);
    await this.glidePoint(x, y, name, ms);
  }

  async glidePoint(x: number, y: number, name: string, ms = 1000): Promise<void> {
    const abs = Date.now() / 1000;
    this.firstGlide ??= abs;
    this.beats.push({ name, kind: 'glide', abs, durationMs: ms });
    await glideToPoint(this.page, x, y, ms * Math.max(this.scale, 0.3));
    this.last = { x, y };
  }

  async click(target: Locator, name: string, glideMs = 1000, hoverMs = 400): Promise<void> {
    await this.glide(target, `${name}:glide`, glideMs);
    await this.page.waitForTimeout(hoverMs * this.scale);
    this.beats.push({ name, kind: 'click', abs: Date.now() / 1000 });
    await clickHere(this.page);
  }

  async type(text: string, name: string): Promise<void> {
    this.beats.push({
      name,
      kind: 'type',
      abs: Date.now() / 1000,
      note: text,
      durationMs: text.length * 60,
    });
    await this.page.keyboard.type(text, { delay: this.dir ? 60 : 2 });
  }

  async paste(text: string, name: string): Promise<void> {
    this.beats.push({ name, kind: 'paste', abs: Date.now() / 1000 });
    await pasteText(this.page, text);
  }

  async key(combo: string, name: string): Promise<void> {
    this.beats.push({ name, kind: 'key', abs: Date.now() / 1000, note: combo });
    await this.page.keyboard.press(combo);
  }

  async scrollBy(total: number, name: string): Promise<void> {
    this.beats.push({
      name,
      kind: 'scroll',
      abs: Date.now() / 1000,
      durationMs: Math.abs(total) * 8,
    });
    const steps = Math.ceil(Math.abs(total) / 30);
    for (let i = 0; i < steps; i += 1) {
      await this.page.mouse.wheel(0, Math.sign(total) * 30);
      await this.page.waitForTimeout(40 * Math.max(this.scale, 0.3));
    }
  }

  async finish(poster = true): Promise<{ seconds: number; frames: number } | null> {
    if (!this.dir || !this.recording) return null;
    if (poster) await this.page.screenshot({ path: `${this.dir}/poster.png`, scale: 'css' });
    const result = await this.recording.stop();
    const cursor = JSON.parse(readFileSync(`${this.dir}/cursor.json`, 'utf8')) as {
      events: { start: number }[];
    };
    const rel0 = cursor.events[0]?.start ?? 0;
    const base = (this.firstGlide ?? this.beats[0]?.abs ?? 0) - rel0;
    const at = (abs: number) => Math.round((abs - base) * 1000);
    writeFileSync(
      `${this.dir}/markers.json`,
      JSON.stringify(
        {
          markers: this.beats
            .filter((b) => b.kind === 'mark')
            .map((b) => ({ name: b.name, t: at(b.abs) / 1000, note: b.note })),
        },
        null,
        2
      ) + '\n'
    );
    writeFileSync(
      `${this.dir}/timing.json`,
      JSON.stringify(
        {
          chapter: this.id,
          cursorStart: JSON.parse(readFileSync(`${this.dir}/cursor.json`, 'utf8')).from,
          cursorEnd: this.last,
          durationMs: Math.round(result.seconds * 1000),
          beats: this.beats.map((b) => ({
            ms: at(b.abs),
            name: b.name,
            kind: b.kind,
            ...(b.durationMs ? { durationMs: b.durationMs } : {}),
            ...(b.note ? { note: b.note } : {}),
          })),
        },
        null,
        2
      ) + '\n'
    );
    if (existsSync(`${this.dir}/frames.txt`)) {
      execFileSync('ffmpeg', [
        '-y',
        '-loglevel',
        'error',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        `${this.dir}/frames.txt`,
        '-vsync',
        'cfr',
        '-r',
        '10',
        '-pix_fmt',
        'yuv420p',
        `${this.dir}/review.mp4`,
      ]);
    }
    return result;
  }
}
