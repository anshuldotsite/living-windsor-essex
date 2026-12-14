import * as THREE from 'three';
import { U } from '../engine/env.ts';
import type { Engine } from '../engine/engine.ts';
import type { Road } from '../engine/lanes.ts';
import { Batch, MODELS } from './models.ts';

/** Representative street traffic as 3D cars near the camera, using the ground shader's lane, speed, spacing and density
 *  rules (engine/ground.ts). Farther out the ground keeps painting them; uCar3D tells it where to stop. Simulated, not observed. */
const hash = (a: number, b: number, c: number) => { let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const PAINT = [[.94, .94, .92, .24], [.68, .70, .73, .16], [.13, .14, .16, .10], [.72, .10, .08, .12], [.12, .30, .66, .12], [.45, .47, .50, .08], [.88, .68, .12, .04], [.10, .42, .36, .04], [.36, .07, .06, .1]] as const;
const KINDS: [string, number][] = [['sedan', .5], ['suv', .3], ['pickup', .1], ['van', .1]];

export class Traffic {
  group = new THREE.Group(); private batch = new Map<string, Batch>(); private near: Road[] = []; on = true;
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private P = new THREE.Vector3(); private S = new THREE.Vector3(1, 1, 1); private Y = new THREE.Vector3(0, 1, 0); private C = new THREE.Color();
  constructor(private en: Engine, private max = 1400) { this.group.matrixAutoUpdate = false; en.scene.add(this.group); }
  private b(k: string) { let b = this.batch.get(k); if (!b) this.batch.set(k, (b = new Batch(MODELS[k].geo, false, this.group, (o) => this.en.casters.push(o), 64))); return b; }

  update() {
    const mpp = this.en.mpp, car = U.uCar3D.value as THREE.Vector3;
    if (!this.on || U.uTrafficOn.value < 0.5 || mpp > 1.1) { car.z = 0; for (const b of this.batch.values()) b.flush(); return; }
    const pose = this.en.rig.pose, R = Math.min(900, Math.max(260, mpp * 1300)), R2 = (R - 30) ** 2, T = U.uTime.value as number, tr = U.uTraffic.value as number;
    car.set(pose.x, pose.z, R); let count = 0;
    for (const q of this.en.city.roadsNear(pose.x, pose.z, R, this.near)) {
      const m = q.m, n = Math.max(1, q.info % 16), one = (q.info % 32) >= 16, lw = (q.hw * 2 - (m === 32 ? 2.4 : m === 31 ? 1.6 : 2)) / n;
      const gap = m === 32 ? 42 : m === 31 ? 38 : 74, den = tr * (m === 32 ? 0.95 : m === 31 ? 0.7 : 0.42);
      for (let ln = 0; ln < n; ln++) {
        const dir = one || ln >= n / 2 ? 1 : -1, spd = (m === 32 ? 24 : m === 31 ? 10 : 7.5) * (0.9 + 0.2 * hash(ln, 3, 0)), side = (ln + 0.5) * lw - lw * n * 0.5;
        const lo = (dir > 0 ? 0 : -q.len) - T * spd, hi = (dir > 0 ? q.len : 0) - T * spd;
        for (let c = Math.floor(lo / gap); c <= Math.floor(hi / gap); c++) {
          if (hash(c, ln, q.id) >= den) continue;
          const big = hash(c, 9, q.id) > 0.93, half = big ? 4.5 : 2.6, sc = c * gap + gap * 0.5 - (hash(c, ln + 37, q.id) - 0.5) * gap * 0.4, a = dir * (sc + T * spd);
          if (a < half || a > q.len - half || count >= this.max) continue;
          const p = q.p, s = q.s; let i = 0, j = s.length - 1; while (j - i > 1) { const k = (i + j) >> 1; if (s[k] <= a) i = k; else j = k; }
          const f = (a - s[i]) / (s[j] - s[i] || 1), I = i * 5, J = j * 5, rx = p[I + 3] + (p[J + 3] - p[I + 3]) * f, rz = p[I + 4] + (p[J + 4] - p[I + 4]) * f;
          const x = p[I] + (p[J] - p[I]) * f + rx * side, z = p[I + 2] + (p[J + 2] - p[I + 2]) * f + rz * side;
          if ((x - pose.x) ** 2 + (z - pose.z) ** 2 > R2) continue;
          const dx = (p[J] - p[I]) * dir, dz = (p[J + 2] - p[I + 2]) * dir;
          this.Q.setFromAxisAngle(this.Y, Math.atan2(-dx, -dz)); this.P.set(x, p[I + 1] + (p[J + 1] - p[I + 1]) * f + 0.05, z);
          let u = hash(c, ln + 71, q.id), kind = 'truck'; if (!big) for (const [k, w] of KINDS) { if ((u -= w) < 0) { kind = k; break; } }
          let v = hash(c, ln + 113, q.id), col: readonly number[] = PAINT[0]; for (const pc of PAINT) { if ((v -= pc[3]) < 0) { col = pc; break; } }
          this.b(kind).add(this.M.compose(this.P, this.Q, this.S), this.C.setRGB(col[0], col[1], col[2]), c, 0); count++;
        }
      }
    }
    for (const b of this.batch.values()) b.flush();
  }
}
