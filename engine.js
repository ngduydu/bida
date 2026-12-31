// Vật lý + luật bida, không dính giao diện nên test được bằng node. Đơn vị: mét, giây. y hướng lên.
export const R = 0.028575, L = 1.27, W = 0.635; // bàn 9 feet: nửa dài, nửa rộng
// Núm chỉnh cảm giác bàn
export const T = { slide: 0.2, roll: 0.011, spin: 11, ballE: 0.95, ballMu: 0.06, railE: 0.86, railMu: 0.17, maxV: 8.5 };
const G = 9.81, K = 2.5 / R;
export const CORNER = 0.083, SIDE = 0.066, DEPTH = 0.05, CJ = 0.064, SJ = 0.0125;
export const POCKETS = [];
for (const sx of [-1, 0, 1]) for (const sz of [-1, 1])
  POCKETS.push(sx ? { x: sx * (L + .035), z: sz * (W + .035), r: .062, sx, sz } : { x: 0, z: sz * (W + .062), r: .055, sx, sz });
// Mỗi băng là đa giác 4 điểm: 2 điểm mép + 2 điểm hàm lỗ
export const CUSHIONS = [];
for (const s of [-1, 1]) {
  for (const t of [-1, 1]) CUSHIONS.push([[t * SIDE, s * W], [t * (L - CORNER), s * W], [t * (L - CORNER + CJ), s * (W + DEPTH)], [t * (SIDE - SJ), s * (W + DEPTH)]]);
  CUSHIONS.push([[s * L, -(W - CORNER)], [s * L, W - CORNER], [s * (L + DEPTH), W - CORNER + CJ], [s * (L + DEPTH), -(W - CORNER + CJ)]]);
}
export const table = { pool: true }; // false: bàn 3 băng, không lỗ (tỉ lệ bi/bàn gần bằng nhau nên dùng chung cỡ)
const CSEG = [[[-L, W], [L, W]], [[-L, -W], [L, -W]], [[L, -W], [L, W]], [[-L, -W], [-L, W]]];
const SEGS = CUSHIONS.flatMap(([a, b, c, d]) => [[a, b], [b, c], [d, a]]);

export const ball = (n, x, z) => ({ n, x, z, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0, on: true });
export const moving = bs => bs.some(b => b.on && (b.vx || b.vz || b.wx || b.wy || b.wz));
// Các kiểu chơi: 8 = 8 bi, 9 = 9 bi, d = 15 bi tính điểm, 3 = ba băng, l = libre, t = đua giờ
export const GAMES = { 8: { pool: true }, 9: { pool: true }, d: { pool: true, goal: 61 }, 3: { pool: false, goal: 10, need: 3 }, l: { pool: false, goal: 30, need: 0 }, t: { pool: true } };
export function rack(game = '8') {
  if (!GAMES[game].pool) return [ball(0, -L / 2, .18), ball(1, -L / 2, 0), ball(2, L / 2, 0)];
  const nine = game === '9', rows = nine ? [1, 2, 3, 2, 1] : [1, 2, 3, 4, 5], bs = [ball(0, -L / 2, 0)];
  const order = nine ? [1, 5, 3, 7, 9, 2, 6, 4, 8] : [1, 9, 2, 10, 8, 3, 4, 11, 5, 12, 6, 13, 14, 7, 15]; let i = 0;
  rows.forEach((n, r) => { for (let k = 0; k < n; k++)
    bs.push(ball(order[i++], L / 2 + r * R * 1.7335 + Math.random() * 1e-4, (k - (n - 1) / 2) * R * 2.002 + (Math.random() - .5) * 1e-4)); });
  return bs.sort((a, b) => a.n - b.n);
}
// shot: {ang, v, a: xoáy ngang -0.5..0.5, b: xoáy dọc -0.5..0.5}
export function strike(c, s) {
  const dx = Math.cos(s.ang), dz = Math.sin(s.ang), w = K * s.v;
  c.vx = dx * s.v; c.vz = dz * s.v;
  c.wx = w * s.b * dz; c.wz = -w * s.b * dx; c.wy = w * s.a;
}
// Va chạm có ma sát: n là hướng từ bi a tới điểm chạm; o = bi kia hoặc null (băng)
function impact(a, o, nx, nz, e, mu) {
  const vn = (a.vx - (o ? o.vx : 0)) * nx + (a.vz - (o ? o.vz : 0)) * nz;
  if (vn <= 0) return 0;
  const J = (1 + e) * vn * (o ? .5 : 1);
  const wx = a.wx + (o ? o.wx : 0), wy = a.wy + (o ? o.wy : 0), wz = a.wz + (o ? o.wz : 0);
  let ux = a.vx - (o ? o.vx : 0) - vn * nx + R * wy * nz, uy = R * (wz * nx - wx * nz), uz = a.vz - (o ? o.vz : 0) - vn * nz - R * wy * nx;
  const u = Math.hypot(ux, uy, uz), Jt = Math.min(mu * J, u / (o ? 7 : 3.5));
  if (u > 1e-9) { ux /= u; uy /= u; uz /= u; }
  a.vx -= J * nx + Jt * ux; a.vz -= J * nz + Jt * uz;
  if (o) { o.vx += J * nx + Jt * ux; o.vz += J * nz + Jt * uz; }
  const q = -K * Jt, cx = -nz * uy * q, cy = (nz * ux - nx * uz) * q, cz = nx * uy * q;
  for (const b of o ? [a, o] : [a]) { b.wx += cx; b.wy += cy; b.wz += cz; }
  return vn;
}
export function step(bs, dt, ev) {
  for (const b of bs) {
    if (!b.on || !(b.vx || b.vz || b.wx || b.wy || b.wz)) continue;
    const ux = b.vx + R * b.wz, uz = b.vz - R * b.wx, u = Math.hypot(ux, uz);
    if (u > 1e-6) { // đang trượt trên nỉ
      const k = Math.min(T.slide * G * dt, u / 3.5) / u, ax = -ux * k, az = -uz * k;
      b.vx += ax; b.vz += az; b.wx -= K * az; b.wz += K * ax;
    } else {
      const v = Math.hypot(b.vx, b.vz), f = v ? Math.max(0, 1 - T.roll * G * dt / v) : 0;
      b.vx *= f; b.vz *= f; b.wx = b.vz / R; b.wz = -b.vx / R;
    }
    b.wy = Math.sign(b.wy) * Math.max(0, Math.abs(b.wy) - T.spin * dt);
    b.x += b.vx * dt; b.z += b.vz * dt;
    if (Math.abs(b.x) > L - .1 || Math.abs(b.z) > W - .04) {
      let p = table.pool && POCKETS.find(p => Math.hypot(b.x - p.x, b.z - p.z) < p.r);
      if (table.pool && !p && (Math.abs(b.x) > L + .09 || Math.abs(b.z) > W + .09)) p = POCKETS.reduce((m, q) => Math.hypot(b.x - q.x, b.z - q.z) < Math.hypot(b.x - m.x, b.z - m.z) ? q : m);
      if (p) { ev?.('pot', Math.hypot(b.vx, b.vz), b, p); b.on = false; b.vx = b.vz = b.wx = b.wy = b.wz = 0; continue; }
      for (const [p, q] of table.pool ? SEGS : CSEG) {
        const sx = q[0] - p[0], sz = q[1] - p[1], t = Math.max(0, Math.min(1, ((b.x - p[0]) * sx + (b.z - p[1]) * sz) / (sx * sx + sz * sz)));
        const ex = p[0] + t * sx - b.x, ez = p[1] + t * sz - b.z, d = Math.hypot(ex, ez);
        if (d >= R || d < 1e-9) continue;
        const nx = ex / d, nz = ez / d, vn = b.vx * nx + b.vz * nz;
        b.x -= nx * (R - d); b.z -= nz * (R - d);
        if (vn > 0) { impact(b, null, nx, nz, Math.max(.5, T.railE - .035 * vn), T.railMu); ev?.('rail', vn, b); }
      }
    }
  }
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    const a = bs[i], b = bs[j]; if (!a.on || !b.on) continue;
    const dx = b.x - a.x, dz = b.z - a.z; if (dx > 2 * R || dx < -2 * R || dz > 2 * R || dz < -2 * R) continue;
    const d = Math.hypot(dx, dz); if (d >= 2 * R || d < 1e-9) continue;
    const nx = dx / d, nz = dz / d, o = (2 * R - d) / 2;
    a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
    const v = impact(a, b, nx, nz, T.ballE, T.ballMu); if (v) ev?.('hit', v, a, b);
  }
}
// cue: số bi cái; rails: số băng bi cái chạm trước khi chạm đủ 2 bi (dùng cho 3 băng)
export const newEv = (cue = 0) => ({ cue, first: null, pots: [], rail: false, touch: [], rails: 0 });
export function record(e, type, a, b, v = 1) {
  if (type === 'hit' && (a.n === e.cue || b.n === e.cue)) { const o = a.n === e.cue ? b.n : a.n; e.first ??= o; if (!e.touch.includes(o)) e.touch.push(o); }
  if (type === 'rail') { if (e.first !== null) e.rail = true; if (a.n === e.cue && e.touch.length < 2 && v > .03) e.rails++; }
  if (type === 'pot') { e.pots.push(a.n); if (a.n) e.rail = true; }
}
export function simulate(src, shot, dt = 1 / 400) {
  const bs = src.map(b => ({ ...b })), cue = shot.cue || 0, e = newEv(cue);
  strike(bs[cue], shot);
  for (let i = 0; i < 20 / dt && moving(bs); i++) step(bs, dt, (t, v, a, b) => record(e, t, a, b, v));
  return { bs, e };
}
export const groupOf = n => n === 0 || n === 8 ? null : n < 8 ? 'tron' : 'khoang';
export const left = (bs, g) => bs.filter(b => b.on && groupOf(b.n) === g).length;
export function legal(game, bs, g, cue = 0) { // các bi được phép chạm trước
  const on = bs.filter(b => b.on && b.n !== cue).map(b => b.n);
  if (game === '9' || game === 'd') return on.length ? [Math.min(...on)] : [];
  if (game !== '8') return on;
  return on.filter(n => g ? (left(bs, g) ? groupOf(n) === g : n === 8) : n !== 8);
}
// before: bi trước cú đánh, g: nhóm của người đánh, brk: cú phá
export function judge(game, before, e, g, brk) {
  const out = { foul: '', keep: false, group: null, over: null, spot: [], pts: 0 }, G = GAMES[game];
  if (!G.pool) { out.keep = e.touch.length === 2 && e.rails >= G.need; out.pts = +out.keep; return out; }
  if (e.pots.includes(0)) out.foul = 'Bi cái rơi lỗ';
  else if (e.first === null) out.foul = 'Không chạm bi nào';
  else if (!(game === '8' && brk) && !legal(game, before, g).includes(e.first)) out.foul = 'Chạm sai bi trước';
  else if (!e.rail) out.foul = 'Không có bi nào chạm băng';
  const ok = !out.foul, pots = e.pots.filter(n => n);
  if (game === '9') { if (pots.includes(9)) ok ? out.over = 'win' : out.spot = [9]; out.keep = ok && pots.length > 0; return out; }
  if (game === 'd') { if (ok) out.pts = pots.reduce((a, b) => a + b, 0); else out.spot = pots; out.keep = ok && pots.length > 0; return out; }
  if (pots.includes(8)) {
    if (brk) out.spot = [8];
    else { out.over = ok && g && left(before, g) === 0 ? 'win' : 'lose'; return out; }
  }
  if (ok) {
    const own = pots.filter(n => n !== 8);
    if (!g && !brk && own.length) out.group = groupOf(own[0]);
    out.keep = brk ? pots.length > 0 : own.some(n => groupOf(n) === (g || out.group));
  }
  return out;
}
const clear = (bs, x0, z0, x1, z1, skip) => {
  const dx = x1 - x0, dz = z1 - z0, l = dx * dx + dz * dz;
  return !bs.some(b => { if (!b.on || skip.includes(b.n)) return false;
    const t = Math.max(0, Math.min(1, ((b.x - x0) * dx + (b.z - z0) * dz) / l));
    return Math.hypot(x0 + t * dx - b.x, z0 + t * dz - b.z) < 2 * R; });
};
// Các đường ăn thẳng, dễ trước
export function potShots(game, bs, g) {
  const c = bs[0], out = [];
  for (const n of legal(game, bs, g)) for (const p of POCKETS) {
    const b = bs[n], px = p.x - p.sx * .05, pz = p.z - p.sz * (p.sx ? .05 : .06), d = Math.hypot(px - b.x, pz - b.z) || 1e-6;
    const ux = (px - b.x) / d, uz = (pz - b.z) / d, gx = b.x - ux * 2 * R, gz = b.z - uz * 2 * R, cd = Math.hypot(gx - c.x, gz - c.z) || 1e-6;
    const cut = ((gx - c.x) * ux + (gz - c.z) * uz) / cd;
    if (cut < .25 || (!p.sx && Math.abs(uz) < .55) || !clear(bs, b.x, b.z, px, pz, [0, n]) || !clear(bs, c.x, c.z, gx, gz, [0, n])) continue;
    out.push({ ang: Math.atan2(gz - c.z, gx - c.x), ease: cut * cut / ((.4 + d) * (.4 + cd)), d: d + cd });
  }
  return out.sort((a, b) => b.ease - a.ease);
}
export function candidates(game, bs, g, cue = 0, many = 400) {
  const out = [], c = bs[cue], rnd = (a, b) => a + Math.random() * (b - a);
  if (!GAMES[game].pool) { // bàn không lỗ: rải ngẫu nhiên quanh hai bi mục tiêu
    for (let i = 0; i < many; i++) { const o = bs[legal(game, bs, null, cue)[i % 2]], d = Math.hypot(o.x - c.x, o.z - c.z);
      out.push({ cue, ang: Math.atan2(o.z - c.z, o.x - c.x) + rnd(-1, 1) * Math.asin(Math.min(1, 1.95 * R / d)), v: rnd(1.5, game === '3' ? 6 : 3.5), a: rnd(-.4, .4), b: rnd(-.35, .4) }); }
    return out;
  }
  for (const s of potShots(game, bs, g).slice(0, 6)) for (const v of [1.5, 2.4, 3.6]) for (const b of [-.35, 0, .3]) out.push({ ang: s.ang, v: v + s.d * .3, a: 0, b });
  for (let i = 0; i < 40; i++) out.push({ ang: rnd(0, 7), v: rnd(1.5, 4.5), a: 0, b: 0 });
  for (const n of legal(game, bs, g)) out.push({ ang: Math.atan2(bs[n].z - c.z, bs[n].x - c.x), v: 2.5, a: 0, b: 0 });
  return out;
}
export function rate(game, bs, shot, g) {
  const r = simulate(bs, shot), j = judge(game, bs, r.e, g, false);
  if (j.over) return j.over === 'win' ? 1e4 : -1e4;
  if (j.foul) return -500;
  if (!GAMES[game].pool) return j.keep ? 100 - shot.v : r.e.touch.length * 10 + Math.min(3, r.e.rails);
  return j.keep ? 100 + j.pts + 40 * Math.min(1, potShots(game, r.bs, g || j.group)[0]?.ease || 0) : 0;
}
