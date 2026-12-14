/** Drivable road centrelines, read back from a ground tile's overlay ribbons (tools/bake/bake.py ribbon():
 *  vertex pairs left/right with across 0/255), so 3D traffic follows the same roads the ground shader paints. */
export interface Road { id: number; m: number; info: number; hw: number; len: number; x0: number; z0: number; x1: number; z1: number;
  /** per point: x, y, z, right-x, right-z (world metres) */ p: Float32Array; s: Float32Array }

export function roads(op: Int16Array, oa: Uint8Array, cx: number, cz: number, seed: number): Road[] {
  const out: Road[] = [], n = oa.length / 4, pt: number[] = [];
  const ok = (i: number) => { const m = oa[i * 4]; return m >= 30 && m <= 32 && oa[i * 4 + 3] < 250 && oa[i * 4 + 1] === 0 && oa[i * 4 + 5] === 255 && oa[i * 4 + 4] === m; };
  const flush = (m: number, info: number, w8: number) => {
    const k = pt.length / 5; if (k >= 2) {
      const p = Float32Array.from(pt), s = new Float32Array(k); let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let j = 0; j < k; j++) { if (j) s[j] = s[j - 1] + Math.hypot(p[j * 5] - p[j * 5 - 5], p[j * 5 + 2] - p[j * 5 - 3]); x0 = Math.min(x0, p[j * 5]); x1 = Math.max(x1, p[j * 5]); z0 = Math.min(z0, p[j * 5 + 2]); z1 = Math.max(z1, p[j * 5 + 2]); }
      if (s[k - 1] > 8) out.push({ id: (seed * 7919 + out.length * 131) | 0, m, info, hw: w8 / 8, len: s[k - 1], x0, z0, x1, z1, p, s });
    }
    pt.length = 0;
  };
  let cur = -1, info = 0, w8 = 0, al = 0;
  for (let i = 0; i + 1 < n; ) {
    if (!ok(i)) { if (cur >= 0) { flush(cur, info, w8); cur = -1; } i++; continue; }
    const m = oa[i * 4], f = oa[i * 4 + 3], w = oa[i * 4 + 2];
    if (cur >= 0 && (m !== cur || f !== info || w !== w8)) flush(cur, info, w8);
    const lx = op[i * 4] / 16, ly = op[i * 4 + 1] / 16, lz = op[i * 4 + 2] / 16, rx = op[i * 4 + 4] / 16, ry = op[i * 4 + 5] / 16, rz = op[i * 4 + 6] / 16, d = Math.hypot(rx - lx, rz - lz) || 1;
    const x = cx + (lx + rx) / 2, z = cz + (lz + rz) / 2, k = pt.length;
    // a ribbon's along value grows with its length; when it doesn't, the next ribbon has started
    const a = op[i * 4 + 3] / 4; if (k && Math.abs(a - al - Math.hypot(x - pt[k - 5], z - pt[k - 3])) > 1.5) flush(m, f, w);
    pt.push(x, (ly + ry) / 2, z, (rx - lx) / d, (rz - lz) / d); cur = m; info = f; w8 = w; al = a; i += 2;
  }
  if (cur >= 0) flush(cur, info, w8);
  return out;
}
