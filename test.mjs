import assert from 'node:assert';
import * as P from './engine.js';
const run = (bs, s) => P.simulate(bs, s, 1 / 1000);
const two = () => [P.ball(0, -.5, 0), P.ball(1, 0, 0)];
// hướng bi cái 0,4 giây sau khi chạm bi thẳng
const after = b => { const s = two(); let hit = false; P.strike(s[0], { ang: 0, v: 2.5, a: 0, b }); while (!hit) P.step(s, .001, t => hit ||= t === 'hit'); for (let i = 0; i < 400; i++) P.step(s, .001); return s[0].vx; };
assert(after(-.45) < -.1, 'cú rút phải lùi ' + after(-.45)); assert(after(.4) > .3, 'cú cu lê phải tiến ' + after(.4));
const z = a => { const b = [P.ball(0, 0, 0)]; P.strike(b[0], { ang: 0, v: 2, a, b: 0 }); while (b[0].vx > 0) P.step(b, .001); return b[0].vz; };
assert(z(.4) * z(-.4) < 0, 'xoáy ngang phải đổi góc băng');
for (const p of P.POCKETS) { // bi thẳng lỗ phải vào
  const dx = p.sx ? -p.sx * .707 : 0, dz = p.sx ? -p.sz * .707 : -p.sz;
  const bs = [P.ball(0, p.x + dx * .6, p.z + dz * .6), P.ball(1, p.x + dx * .3, p.z + dz * .3)];
  assert(run(bs, { ang: Math.atan2(-dz, -dx), v: 2, a: 0, b: -.2 }).e.pots.includes(1), 'lỗ ' + p.sx + p.sz);
}
let pots = 0, t = Date.now();
for (let i = 0; i < 30; i++) { const r = run(P.rack(), { ang: (Math.random() - .5) * .04, v: 8.5, a: 0, b: 0 }); pots += r.e.pots.length;
  assert(!P.moving(r.bs), 'phải dừng'); for (const b of r.bs) if (b.on) assert(Math.abs(b.x) < P.L + .05 && Math.abs(b.z) < P.W + .06 && isFinite(b.x)); }
console.log('phá bi: trung bình', pots / 30, 'bi vào,', (Date.now() - t) / 30, 'ms/lần');
const bs = P.rack(), E = e => ({ ...P.newEv(), first: 1, rail: true, ...e }), J = (e, g, brk, game = '8') => P.judge(game, bs, E(e), g, brk);
assert(J({ pots: [0] }, null).foul); assert(J({ first: 9 }, 'tron').foul); assert.equal(J({ pots: [2] }, null).group, 'tron');
assert.equal(J({ pots: [8] }, 'tron').over, 'lose'); assert.deepEqual(J({ pots: [8] }, null, true).spot, [8]);
const e8 = bs.map(b => ({ ...b, on: b.n === 0 || b.n > 7 })); assert.equal(P.judge('8', e8, E({ first: 8, pots: [8] }), 'tron').over, 'win');
assert.equal(J({ pots: [9] }, null, false, '9').over, 'win'); assert(J({ first: 2 }, null, false, '9').foul); assert.deepEqual(J({ pots: [0, 9] }, null, false, '9').spot, [9]);
assert.equal(J({ pots: [3, 15] }, null, false, 'd').pts, 18); assert.equal(J({ first: 4, pots: [4] }, null, false, 'd').pts, 0);
assert.equal(J({ touch: [1, 2], rails: 2 }, null, false, '3').pts, 0); assert.equal(J({ touch: [1, 2], rails: 3 }, null, false, '3').pts, 1); assert.equal(J({ touch: [2, 1] }, null, false, 'l').pts, 1);
// máy tự đấu từng kiểu chơi: phải kết thúc ván
for (const game of ['8', '9', 'd', '3', 'l']) {
  const G = P.GAMES[game]; P.table.pool = G.pool; let s = P.rack(game), g = [null, null], sc = [0, 0], turn = 0, n = 0, brk = true, over; const goal = G.pool ? G.goal : 3, t0 = Date.now();
  while (!over && n++ < 200) { const cue = G.pool ? 0 : turn, c = brk && G.pool ? [{ ang: 0, v: 8, a: 0, b: 0 }] : P.candidates(game, s, g[turn], cue, 150);
    const best = c.map(x => [P.rate(game, s, x, g[turn]), x]).sort((a, b) => b[0] - a[0])[0][1];
    const r = P.simulate(s, best), j = P.judge(game, s, r.e, g[turn], brk); brk = false; s = r.bs; over = j.over; sc[turn] += j.pts; if (goal && sc[turn] >= goal) over = 'win';
    for (const k of j.spot) Object.assign(s[k], P.ball(k, P.L / 2, (Math.random() - .5) * .8)); if (!s[0].on) Object.assign(s[0], P.ball(0, -.8, .1));
    if (!s.some(b => b.on && b.n)) over ||= 'hết bi';
    if (j.group) { g[turn] = j.group; g[1 - turn] = j.group === 'tron' ? 'khoang' : 'tron'; } if (!j.keep) turn = 1 - turn; }
  assert(over, 'ván phải xong: ' + game); console.log('kiểu', game, 'xong sau', n, 'cú:', over, sc.join('-'), Date.now() - t0, 'ms');
}
console.log('OK hết');

{ // sảnh: gói tin và sổ bàn
  const H = await import('./hall.js'), msgs = [], p = H.publish('{"a":"ạ"}'), two = new Uint8Array([...p, ...p]); let rest = H.parse(two.slice(0, p.length + 5), s => msgs.push(s)); rest = H.parse(new Uint8Array([...rest, ...two.slice(p.length + 5)]), s => msgs.push(s));
  assert.deepEqual(msgs, ['{"a":"ạ"}', '{"a":"ạ"}']); assert.equal(rest.length, 0); const long = 'x'.repeat(300); H.parse(H.publish(long), s => assert.equal(s, long));
  const b = new H.Board(); b.put({ id: 'aaaaaaaa', b: 1, n: ['An'] }, 0); b.put({ id: 'bbbbbbbb', b: 1, n: ['Cướp bàn'] }, 1000); assert.equal(b.at(1).names[0], 'An'); assert.equal(b.quick(), 1);
  b.put({ id: 'aaaaaaaa', b: 2, n: ['An', 'B', 'C', 'D'], s: 1 }, 2000); assert(!b.at(1)); assert.equal(b.at(2).names.length, 2); assert.equal(b.quick(), 1); for (const x of [null, {}, { id: '<b>' }, { id: 'cccccccc', b: 99, n: [1] }, { id: 'cccccccc', b: 3, n: 'x' }]) b.put(x, 2000); assert(!b.at(3));
  b.tidy(60000); assert(!b.at(2)); assert.equal(b.people(), 0); assert.equal(H.tableOf(H.codeOf(12)), 12); assert.equal(H.tableOf('ban00013'), 0); assert.equal(H.tableOf(H.codeOf(12, 3)), 12); assert.equal(H.spareOf(H.codeOf(12, 3)), 3); assert.equal(H.spareOf('ban00012'), 0); assert.equal(H.tableOf('ban00412'), 0); assert.equal(H.tableOf(null), 0); console.log('sảnh OK');
}
