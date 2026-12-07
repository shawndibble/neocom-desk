export const REST_ZOOM = 1.35;
const DISTANCE = 2.7 / REST_ZOOM;
const [NEAREST, FARTHEST] = [0.507 * REST_ZOOM, 1.96 * REST_ZOOM];
const [YAW, PITCH] = [0.628, 0.5];
const STEEPEST = 1.5;
const SPEED = 0.006;
export interface Eye {
  position: number[];
  view: number[];
}
export class Camera {
  readonly #nearest: number;
  readonly #farthest: number;
  #target: readonly [number, number, number];
  #current: readonly [number, number, number];
  constructor(reach: number, glide = true) {
    const rest = Math.log(DISTANCE * reach);
    this.#nearest = rest + Math.log(NEAREST);
    this.#farthest = rest + Math.log(FARTHEST);
    this.#target = [YAW, PITCH, rest];
    this.#current = glide ? [YAW + 0.8, PITCH + 0.2, this.#farthest] : this.#target;
  }
  rotate(yaw: number, pitch: number) {
    const [oldYaw, oldPitch, distance] = this.#target;
    this.#target = [oldYaw + yaw, clamp(oldPitch + pitch, -STEEPEST, STEEPEST), distance];
  }
  zoom(factor: number) {
    const [yaw, pitch, distance] = this.#target;
    this.#target = [yaw, pitch, clamp(distance + Math.log(factor), this.#nearest, this.#farthest)];
  }
  move(milliseconds: number): boolean {
    const left = Math.exp(-SPEED * milliseconds);
    const step = (i: 0 | 1 | 2) => this.#target[i] + (this.#current[i] - this.#target[i]) * left;
    this.#current = [step(0), step(1), step(2)];
    return this.#current.some((value, i) => Math.abs(value - this.#target[i]!) > 0.0002);
  }
  get eye(): Eye {
    const [yaw, pitch, distance] = this.#current;
    const [sinYaw, cosYaw, sinPitch, cosPitch] = [
      Math.sin(yaw),
      Math.cos(yaw),
      Math.sin(pitch),
      Math.cos(pitch),
    ];
    const back = [sinYaw * cosPitch, sinPitch, cosYaw * cosPitch];
    const right = [cosYaw, 0, -sinYaw];
    const up = [-sinYaw * sinPitch, cosPitch, -cosYaw * sinPitch];
    return {
      position: back.map((value) => value * Math.exp(distance)),
      view: [0, 1, 2].flatMap((axis) => [right[axis]!, up[axis]!, -back[axis]!]),
    };
  }
}
function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value));
}
