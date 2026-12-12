import type { Hologram } from '@eveshipfit/hologram';
import { Camera } from './camera';
import { addControls } from './controls';
import { loadFiles } from './load';
import { createScene } from './scene';
import { skinBitmaps, type IdlePose, type Skin } from './skin';

const FILL_MS = 1300;

export interface ShowOptions {
  signal: AbortSignal;
  controls?: HTMLElement | null;
  glide?: boolean;
  onLost?: () => void;
  compact?: boolean;
  pose?: Promise<IdlePose | null>;
}

export interface ShownShip {
  applySkin: (skin: Skin, animate: boolean) => void;
  partCount: number;
}

const SUPERSAMPLE = 2;
const MAX_CANVAS = 2048;

interface PosedScene {
  readonly skinned: boolean;
  setPose(idle: IdlePose): number;
}

export function poseBeforeSkin(
  pose: Promise<IdlePose | null>,
  signal: AbortSignal,
  scene: PosedScene,
  posed: (reach: number) => void
): Promise<void> {
  return pose.then(
    (idle) => {
      if (idle === null || signal.aborted || scene.skinned) return;
      posed(scene.setPose(idle));
    },
    () => undefined
  );
}

export async function showShip(
  canvas: HTMLCanvasElement,
  hologram: Hologram,
  typeId: number,
  { signal, controls = canvas, glide = true, onLost, compact = false, pose }: ShowOptions
): Promise<ShownShip> {
  signal.throwIfAborted();
  const gl = canvas.getContext('webgl2', { alpha: false, depth: false, antialias: false });
  if (gl === null) throw new Error('This browser has no WebGL 2');
  const free = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  signal.addEventListener('abort', free, { once: true });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    onLost?.();
  });

  let scene: ReturnType<typeof createScene>;
  let files: Awaited<ReturnType<typeof loadFiles>>;
  try {
    files = await loadFiles(hologram, typeId, signal);
    try {
      signal.throwIfAborted();
      scene = createScene(gl, files);
    } finally {
      for (const bitmap of [...files.normalMaps, ...files.nebula, files.grid]) bitmap.close();
    }
  } catch (error) {
    free();
    throw error;
  }
  const camera = new Camera(files.hull.radius / files.hull.size, glide);
  let frame: number | undefined;
  let last: number | undefined;
  let fillStart: number | undefined;
  let alive = false;
  let visible = true;
  const render = (now: number) => {
    const elapsed = now - (last ?? now);
    const moving = camera.move(elapsed);
    let filling = false;
    if (fillStart !== undefined) {
      const progress = Math.min(1, (now - fillStart) / FILL_MS);
      scene.setFill(progress * progress * (3 - 2 * progress));
      filling = progress < 1;
      if (!filling) fillStart = undefined;
    }
    scene.draw(camera.eye, now / 1000);
    const again = moving || filling || (alive && visible);
    last = again ? now : undefined;
    frame = again ? requestAnimationFrame(render) : undefined;
  };
  const wake = () => {
    frame ??= requestAnimationFrame(render);
  };

  const observer = new ResizeObserver(() => {
    canvas.width = canvas.height = Math.min(
      MAX_CANVAS,
      Math.round(canvas.clientWidth * SUPERSAMPLE)
    );
    scene.draw(camera.eye, performance.now() / 1000);
    wake();
  });
  observer.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    if (visible) wake();
  });
  visibility.observe(canvas);
  if (controls !== null) addControls(controls, camera, wake, signal);
  signal.addEventListener('abort', () => {
    observer.disconnect();
    visibility.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
  });

  if (pose)
    void poseBeforeSkin(pose, signal, scene, (reach) => {
      camera.refit(reach);
      wake();
    });

  return {
    partCount: files.hull.parts.length,
    applySkin(skin, animate) {
      if (signal.aborted) {
        for (const bitmap of skinBitmaps(skin)) bitmap?.close();
        return;
      }
      alive = animate && !compact;
      camera.refit(scene.setSkin(skin, alive));
      for (const bitmap of skinBitmaps(skin)) bitmap?.close();
      if (animate) {
        scene.setFill(0.0001);
        fillStart = performance.now();
      } else {
        scene.setFill(1);
      }
      wake();
    },
  };
}
