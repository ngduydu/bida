// Máy chọn cú đánh. Chạy ở luồng riêng (Web Worker, giống Task.Run bên C#) để hình không khựng lúc máy nghĩ.
import * as P from './engine.js';
const { R, L, W } = P;
export function think({ game, bs, g, cue, level, brk, hand, pool }) {
  P.table.pool = pool; const c = bs[cue]; let pos = null, best = { ang: 0, v: 8, a: 0, b: 0 }, top = -1, sc = -1e9;
  const free = (x, z) => !bs.some(b => b.on && b !== c && Math.hypot(b.x - x, b.z - z) < 2.02 * R);
  if (hand && !brk) {
    const old = [c.x, c.z];
    for (let i = 0; i < 80; i++) { const x = (Math.random() * 2 - 1) * (L - .1), z = (Math.random() * 2 - 1) * (W - .1); if (!free(x, z)) continue; c.x = x; c.z = z; const e = P.potShots(game, bs, g)[0]?.ease || 0; if (e > top) { top = e; pos = [x, z]; } }
    [c.x, c.z] = pos || old;
  }
  if (!(brk && pool)) for (const s of P.candidates(game, bs, g, cue, [0, 50, 130, 350][level])) { const r = P.rate(game, bs, s, g); if (r > sc) { sc = r; best = s; } }
  return { pos, best };
}
if (typeof WorkerGlobalScope !== 'undefined') onmessage = e => postMessage(think(e.data));
