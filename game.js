import * as THREE from './vendor/three.module.min.js';
import * as P from './engine.js';
import { build, CLOTHS, COL } from './room.js';
import { Net } from './net.js';
import { Hall, TABLES, SPARE, codeOf, spareOf, tableOf } from './hall.js';
const { R, L, W } = P, $ = id => document.getElementById(id), V = (x, y, z) => new THREE.Vector3(x, y, z);
const num = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(v) ? v : 0)), clean = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Khách';
const TITLE = { 8: 'Bida 8 bi', 9: 'Bida 9 bi', d: '15 bi tính điểm', 3: 'Bida 3 băng', l: 'Bida libre', t: 'Đua giờ' };

// ---------- Trạng thái ván ----------
// turn = đội (0/1), seat = người đang đánh, ghế chẵn đội 0, ghế lẻ đội 1; rot = lượt trong từng đội
let game = '8', opp = 'solo', players = ['Bạn'], bs = P.rack(), turn = 0, seat = 0, rot = [0, 0], groups = [null, null], score = [0, 0], brk = true, hand = true, phase = 'menu', gid = 0, breaker = 0; // phase: menu | aim | ai | run
let ang = 0, tgt = 0, spin = { a: 0, b: 0 }, power = 0, before = null, ev = P.newEv(), pend = null, clock = 0, ticking = false, level = 2;
let topView = false, guide = false, zoom = 1, pitch = .2, local = 0, swing = 9, back0 = 0; // swing: giây kể từ lúc đầu cơ chạm bi, âm là đang lao tới
let cueAng = 0, cueSpin = { a: 0, b: 0 }, cueAt = [0, 0], hitV = 0; // local tăng mỗi ván để hủy lượt nghĩ cũ của máy
const pool = () => P.GAMES[game].pool, ci = () => pool() ? 0 : turn, cb = () => bs[ci()], open = () => !$('menu').hidden;
const mine = () => phase === 'aim' && !open() && (opp !== 'net' || seat === net.me);
const team = t => players.map((_, i) => i).filter(i => i % 2 === t);
const pick = t => { const m = team(t); let a = m; if (opp === 'net' && net.host) { a = m.filter(i => net.online(i)); if (!a.length) a = m; } const want = m[rot[t] % m.length]; return a.includes(want) ? want : a[0]; };

// ---------- Cảnh ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.1;
const cam = new THREE.PerspectiveCamera(42, 1, .02, 30), world = build(renderer), { scene, cue } = world; let meshes = world.poolBalls;
const setTable = () => { world.setTable(pool()); meshes = pool() ? world.poolBalls : world.caromBalls; P.table.pool = pool(); meshes.forEach(m => { m.userData.drop = 0; m.quaternion.random(); }); };
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem('bida-' + k); localStorage.setItem('bida-' + k, v); } catch { return null; } };
let clothI = num(+store('cloth'), 0, CLOTHS.length - 1) | 0;
CLOTHS.forEach(([n, c], i) => { const b = document.createElement('button'); b.style.background = c; b.title = b.ariaLabel = 'Nỉ ' + n.toLowerCase(); b.onclick = () => { clothI = i; store('cloth', i); world.setCloth(i); [...$('cloths').children].forEach((x, k) => x.ariaPressed = k === i); }; $('cloths').append(b); }); $('cloths').children[clothI].click();
const mkLine = o => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(1, 0, 0)]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: o })); l.frustumCulled = false; scene.add(l); return l; };
const l1 = mkLine(.75), l2 = mkLine(.95), l3 = mkLine(.4), ghost = new THREE.Mesh(new THREE.RingGeometry(R * .9, R, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85 })); ghost.rotation.x = -Math.PI / 2; scene.add(ghost);
const setLine = (l, x, z, x2, z2) => { const p = l.geometry.attributes.position; p.setXYZ(0, x, R, z); p.setXYZ(1, x2, R, z2); p.needsUpdate = true; };
function drawGuide() {
  const show = guide && mine(); for (const o of [l1, l2, l3, ghost]) o.visible = show; if (!show) return;
  const c = cb(), dx = Math.cos(ang), dz = Math.sin(ang); let t = 9, hit = null, side = 0;
  if (dx) { t = ((dx > 0 ? L - R : R - L) - c.x) / dx; side = 1; } if (dz) { const q = ((dz > 0 ? W - R : R - W) - c.z) / dz; if (q < t) { t = q; side = 2; } } t = Math.max(0, t);
  for (const b of bs) { if (!b.on || b === c) continue; const x = b.x - c.x, z = b.z - c.z, k = x * dx + z * dz, q = 4 * R * R - (x * x + z * z - k * k); if (k > 0 && q > 0 && k - Math.sqrt(q) < t) { t = k - Math.sqrt(q); hit = b; } }
  const gx = c.x + dx * t, gz = c.z + dz * t; setLine(l1, c.x, c.z, gx, gz); ghost.position.set(gx, R, gz); l2.visible = !!hit;
  if (hit) { const nx = (hit.x - gx) / (2 * R), nz = (hit.z - gz) / (2 * R), k = nx * dx + nz * dz; setLine(l2, hit.x, hit.z, hit.x + nx * .4 * k, hit.z + nz * .4 * k); setLine(l3, gx, gz, gx + (dx - k * nx) * .3, gz + (dz - k * nz) * .3); }
  else setLine(l3, gx, gz, gx + (side === 1 ? -dx : dx) * .3, gz + (side === 2 ? -dz : dz) * .3);
  ghost.material.color.set(!hit || opp === 'solo' || (brk && game === '8') || P.legal(game, bs, groups[turn], ci()).includes(hit.n) ? 0xffffff : 0xff4a3d);
}

// ---------- Âm thanh ----------
// Tiếng thu từ bàn bida thật (thư mục tieng/), chỉ tiếng bi lăn là tạo bằng code
let ac, out, roll, clips = {}; const RAW = Object.fromEntries(['co', 'bi1', 'bi2', 'bi3', 'bang', 'lo'].map(n => [n, fetch(`tieng/${n}.wav`).then(r => r.arrayBuffer())]));
function initAudio() {
  {
    try { navigator.audioSession.type = 'playback'; } catch {} // iPhone gạt im lặng vẫn có tiếng
    ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); out = ac.createDynamicsCompressor(); out.threshold.value = -8; out.ratio.value = 8; out.attack.value = .002; out.release.value = .08;
    const pre = ac.createGain(), lim = ac.createWaveShaper(); pre.gain.value = 1 / 8; lim.curve = Float32Array.from({ length: 4097 }, (_, i) => .95 * Math.tanh((i / 2048 - 1) * 8)); out.connect(pre).connect(lim).connect(ac.destination); // chặn đỉnh, loa không rè
    for (const n in RAW) RAW[n].then(b => ac.decodeAudioData(b, d => clips[n] = d)).catch(e => console.warn('Không nạp được tiếng', n, e));
    const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); let y = 0; for (let i = 0; i < d.length; i++) d[i] = (y = y * .97 + (Math.random() * 2 - 1) * .03) * 6;
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = b; src.loop = true; f.type = 'lowpass'; g.gain.value = 0; src.connect(f).connect(g).connect(out); src.start(); roll = { f, g };
  }
}
try { initAudio(); } catch (e) { console.warn('Máy này không mở được tiếng', e); }
function wake() { if (ac && ac.state !== 'running') ac.resume(); }
for (const t of ['pointerup', 'click', 'keydown']) addEventListener(t, wake, true); // điện thoại chỉ cho mở tiếng khi nhấc tay
// vol 0..1; đánh nhẹ thì nhỏ và đục, mạnh thì to và đanh; trái/phải theo chỗ bi trên màn hình
let burst = 0, burstAt = 0;
function snd(name, vol, at, delay = 0) {
  if (!ac || !clips[name] || vol < .015 || performance.now() - last > 900) return;
  if (ac.currentTime - burstAt > .03) { burst = 0; burstAt = ac.currentTime; } vol /= Math.sqrt(++burst); // phá bi: nhiều viên chạm cùng lúc
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = clips[name]; s.playbackRate.value = .95 + Math.random() * .1; f.type = 'lowpass'; f.frequency.value = 2500 + 15000 * Math.min(1, vol); g.gain.value = Math.min(1, vol);
  let end = s.connect(f).connect(g); if (at && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-.7, Math.min(.7, V(at.x, 0, at.z).project(cam).x * .6)); end = end.connect(p); } end.connect(out); s.start(ac.currentTime + delay);
}
function rollSnd() { if (!roll) return; let v = 0; if (phase === 'run' && swing >= 0) for (const b of bs) if (b.on) v += Math.hypot(b.vx, b.vz); roll.g.gain.setTargetAtTime(Math.min(.22, v * .035), ac.currentTime, .05); roll.f.frequency.setTargetAtTime(250 + Math.min(900, v * 130), ac.currentTime, .05); }
function onEv(type, v, a, b) {
  P.record(ev, type, a, b, v);
  if (type === 'hit') snd('bi' + (1 + Math.random() * 3 | 0), (v / 4) ** .7, a);
  if (type === 'rail') snd('bang', (v / 5) ** .8 * .8, a);
  if (type === 'pot') { snd('lo', .55 + Math.min(.4, v * .15), a, .06); const u = meshes[a.n].userData; u.drop = 1e-3; u.p = b; navigator.vibrate?.(25); }
}

// ---------- Giao diện ----------
let msgT; const say = (t, ms = 3000) => { $('msg').textContent = t; $('msg').style.opacity = t ? 1 : 0; clearTimeout(msgT); msgT = setTimeout(() => $('msg').style.opacity = 0, ms); };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const chip = n => { const e = el('i', 'chip' + (n > 8 ? ' s' : ''), n); e.style.setProperty('--c', COL[n > 8 ? n - 8 : n]); return e; };
const time = s => `${s / 60 | 0}:${(s % 60).toFixed(1).padStart(4, '0')}`;
function hud() {
  for (const t of [0, 1]) {
    const e = $('p' + t), solo = opp === 'solo'; e.hidden = phase === 'menu' || (solo && t === 1); e.className = 'pl' + (turn === t ? ' on' : ''); e.replaceChildren();
    const n = el('div', 'nm'); if (solo) n.textContent = TITLE[game]; else team(t).forEach((i, k) => { if (k) n.append(' + '); n.append(el(i === seat ? 'b' : 'span', '', players[i])); }); e.append(n);
    const s = el('div', 'sub'), G = P.GAMES[game], on = bs.filter(b => b.on && b.n).map(b => b.n);
    if (game === 't') s.append(el('span', 'clk', time(clock)), ` còn ${on.length} bi`);
    else if (!G.pool || game === 'd') s.append(el('b', 'sc', score[t]), solo ? ' điểm' : ` / ${G.goal} điểm`);
    else if (game === '9' || solo) { if (turn === t) on.slice(0, 9).forEach(k => s.append(chip(k))); else s.textContent = 'Chờ lượt'; }
    else if (groups[t]) { const r = on.filter(k => P.groupOf(k) === groups[t]); (r.length ? r : [8]).forEach(k => s.append(chip(k))); }
    else s.textContent = 'Chưa chia bi'; e.append(s);
  }
  $('ctl').hidden = phase === 'menu'; $('leave').hidden = $('leave2').hidden = !ban; $('cho').hidden = !waiting(); $('emo').hidden = opp !== 'net' || phase === 'menu';
}
const showMenu = t => { $('menu').hidden = false; $('res').textContent = t; $('resume').hidden = phase === 'menu'; $('again').hidden = phase !== 'menu' || !gid || (opp === 'net' && !net.live()); };
function finish(t) { if (waiting()) return practice(); phase = 'menu'; local++; ticking = false; hud(); showMenu(t); }
function pickGame(g) { game = phase === 'menu' ? g : game; chosen = g; document.querySelectorAll('[data-g]').forEach(b => b.ariaPressed = b.dataset.g === g); $('vs').hidden = g === 't'; $('go').hidden = g !== 't'; $('best').textContent = g === 't' && store('best') ? 'Kỷ lục của bạn: ' + time(+store('best')) : ''; }
let chosen = '8', ban = 0; const waiting = () => !!ban && net.host && opp === 'solo' && phase !== 'menu'; // ban: số bàn đang ngồi trong quán, 0 là không

// ---------- Luồng ván ----------
const freeAt = (x, z, self) => Math.abs(x) <= L - R && Math.abs(z) <= W - R && !bs.some(b => b.on && b !== self && Math.hypot(b.x - x, b.z - z) < 2.02 * R);
function place(b, x, z) { for (let r = 0; r < 2; r += R / 2) for (let a = 0; a < 6.28; a += .4) { const X = x + r * Math.cos(a), Z = z + r * Math.sin(a); if (freeAt(X, Z, b)) { Object.assign(b, P.ball(b.n, X, Z)); meshes[b.n].userData.drop = 0; return; } } }
function start(g, o, names) {
  wake(); if (gid && o === opp && o !== 'solo') breaker = 1 - breaker; else breaker = 0;
  game = g; opp = o; guide = !ban && wantLine; players = names; gid = Math.random() * 1e9 | 0; local++; bs = P.rack(g); setTable(); groups = [null, null]; score = [0, 0]; rot = [0, 0]; brk = true; hand = pool(); clock = 0; ticking = false; pend = null; ang = 0; turn = breaker;
  $('menu').hidden = true; begin(`${TITLE[g]}. ${pool() ? 'Kéo bi trắng để đặt chỗ, rồi phá bi.' : g === '3' ? 'Chạm đủ 3 băng rồi mới chạm bi thứ hai thì ăn điểm.' : 'Chạm cả hai bi kia là ăn điểm.'}`); push();
}
const push = (end = '') => { if (opp === 'net') net.send({ t: 'sync', s: ser(end) }); };
let lastSay = '';
function begin(t) { seat = pick(turn); if (!mine() || brk) spin = { a: 0, b: 0 }; spin = { a: 0, b: 0 }; dot(); phase = opp === 'ai' && turn === 1 ? 'ai' : 'aim'; lastSay = t; hud(); say(t); if (phase === 'ai') think(); }
function shoot(s) { before = bs.map(b => ({ ...b })); ev = P.newEv(ci()); back0 = R + .012 + Math.max(power, s.v / P.T.maxV * .6) * .28; swing = -.1; hitV = s.v; cueAng = s.ang; cueSpin = { a: s.a, b: s.b }; cueAt = [cb().x, cb().z]; P.strike(cb(), s); phase = 'run'; hand = false; acc = 0; power = 0; if (game === 't') ticking = true; hud(); }
function settle() {
  if (opp === 'net' && seat !== net.me) { if (pend) { const s = pend; pend = null; return load(s); } if (!(net.host && !net.online(seat))) return; }
  const j = P.judge(game, before, ev, groups[turn], brk), who = players[seat], solo = opp === 'solo', G = P.GAMES[game], me = turn;
  for (const n of j.spot) if (!solo) place(bs[n], L / 2, 0);
  if (pool() && !bs[0].on) { place(bs[0], -L / 2, 0); hand = true; if (game === 't') clock += 5; }
  const empty = pool() && !bs.some(b => b.on && b.n); score[turn] += j.pts; brk = false;
  if (game === 't') { if (empty) { const old = +store('best') || 1e9, rec = clock < old; if (rec) store('best', clock); pickGame('t'); return finish(`Dọn sạch bàn trong ${time(clock)}.${rec ? ' Kỷ lục mới!' : ''} Cảm ơn bạn đã chơi!`); } return begin(ev.pots.includes(0) ? 'Bi trắng rơi lỗ, cộng 5 giây.' : ''); }
  if (solo) return empty ? finish('Bạn đã dọn sạch bàn. Cảm ơn bạn đã chơi!') : begin(j.pts && !pool() ? 'Ăn điểm!' : '');
  let win = j.over ? (j.over === 'win' ? turn : 1 - turn) : G.goal && score[turn] >= G.goal ? turn : empty ? (score[0] === score[1] ? -1 : +(score[1] > score[0])) : null;
  if (win !== null) { const t = win < 0 ? 'Hòa nhau!' : `${team(win).map(i => players[i]).join(' + ')} thắng!${j.over === 'lose' ? ' Bi 8 vào sai luật.' : ''}`; push(t); return finish(t + ' Cảm ơn mọi người đã chơi!'); }
  if (j.group) { groups[turn] = j.group; groups[1 - turn] = j.group === 'tron' ? 'khoang' : 'tron'; }
  if (!j.keep) { rot[turn] = (rot[turn] + 1) % team(turn).length; turn = 1 - turn; } hand = pool() && !!j.foul; const next = players[pick(turn)];
  begin(j.foul ? `Lỗi: ${j.foul}. ${next} được đặt bi trắng.` : j.group ? `${who} đánh ${j.group === 'tron' ? 'bi trơn' : 'bi khoang'}.` : j.pts ? `${who} ăn ${j.pts} điểm, đánh tiếp.` : j.keep ? `${who} đánh tiếp.` : `Lượt của ${next}.`); push();
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
let brain; const wakeBrain = () => brain ??= new Worker('ai.js', { type: 'module' }), ask = d => new Promise(ok => { // trình duyệt cũ không có luồng riêng thì nghĩ tại chỗ
  const here = () => import('./ai.js').then(m => ok(m.think(d)));
  try { wakeBrain(); brain.onmessage = e => ok(e.data); brain.onerror = here; brain.postMessage(d); } catch { here(); } });
const glide = (ms, f) => new Promise(ok => { const t0 = performance.now(), id = local, go = () => { if (id !== local) return ok(); const k = Math.min(1, (performance.now() - t0) / ms); f(k); k < 1 ? requestAnimationFrame(go) : ok(); }; go(); });
async function think() {
  const id = local, stop = () => id !== local;
  const [{ pos, best }] = await Promise.all([ask({ game, bs, g: groups[1], cue: ci(), level, brk, hand, pool: pool() }), sleep(700)]); if (stop()) return;
  if (pos) { const c = cb(), x = c.x, z = c.z; await glide(450, k => { k = k * k * (3 - 2 * k); c.x = x + (pos[0] - x) * k; c.z = z + (pos[1] - z) * k; }); if (stop()) return; }
  const from = ang, d = Math.atan2(Math.sin(best.ang - from), Math.cos(best.ang - from)); spin = { a: best.a, b: best.b };
  await glide(600 + Math.abs(d) * 300, k => ang = from + d * k * k * k * (k * (6 * k - 15) + 10)); if (stop()) return;
  await glide(520, k => power = best.v / P.T.maxV * k * k * (3 - 2 * k)); if (stop()) return;
  while (open()) { await sleep(200); if (stop()) return; }
  const err = [0, .022, .008, .0016][level] * (Math.random() + Math.random() - 1); shoot({ ...best, ang: ang + err, v: best.v * (1 + err * 4) });
}

// ---------- Chơi qua mạng: người đánh tính kết quả, máy chủ phòng chuyển cho mọi người ----------
const pos = () => bs.map(b => [b.x, b.z, b.on ? 1 : 0]);
const setPos = a => { if (!Array.isArray(a) || a.length !== bs.length) return; bs.forEach((b, i) => { const q = a[i] || []; Object.assign(b, P.ball(b.n, num(q[0], -L, L), num(q[1], -W, W))); b.on = !!q[2]; if (b.on) meshes[b.n].userData.drop = 0; }); };
const ser = end => ({ game, gid, players, bs: pos(), turn, rot, seat, groups, score, brk, hand, guide, end, say: lastSay });
function load(s) {
  if (!s || !P.GAMES[s.game] || !Array.isArray(s.players)) return; const fresh = s.gid !== gid || phase === 'menu'; opp = 'net'; gid = num(s.gid, 0, 1e9);
  if (fresh) { game = s.game; bs = P.rack(game); setTable(); ang = tgt = 0; local++; $('menu').hidden = true; }
  players = s.players.slice(0, 4).map(clean); const pair = (a, f) => [f(a?.[0]), f(a?.[1])], grp = g => g === 'tron' || g === 'khoang' ? g : null;
  setPos(s.bs); turn = s.turn ? 1 : 0; rot = pair(s.rot, v => num(v, 0, 1) | 0); groups = pair(s.groups, grp); score = pair(s.score, v => num(v, 0, 999) | 0); brk = !!s.brk; hand = !!s.hand; guide = !!s.guide; power = 0;
  if (s.end) return finish(String(s.end).slice(0, 120) + ' Cảm ơn mọi người đã chơi!');
  begin(String(s.say ?? '').slice(0, 120)); const real = net.host ? seat : num(s.seat, 0, 3) | 0; if (net.host && real !== s.seat) push(); seat = real; hud(); if (seat === net.me) say(lastSay + ' Tới lượt bạn!');
}
const EMO = ['Hay!', 'Hên thôi!', 'Cay!', 'Lẹ đi!'];
const net = new Net({
  lobby(names) { // danh sách người trong phòng
    const u = $('who'); u.replaceChildren(...names.map((n, i) => { const e = el('li', '', clean(n) + (i === net.me ? ' (bạn)' : '')); e.prepend(el('b', 't' + i % 2, i % 2 ? 'Đội B' : 'Đội A')); return e; }));
    const k = names.length; $('netgo').hidden = !net.host || k < 2; $('swap').hidden = !net.host || k < 3; $('netgo').textContent = `Bắt đầu ${Math.ceil(k / 2)}-${k >> 1}`; $('wait').textContent = net.host ? (k < 2 ? 'Gửi link cho bạn bè. Đủ 2 người là chơi được, 4 người thì đánh 2-2.' : '') : 'Đã vào phòng. Chờ chủ phòng bắt đầu.'; if (ban && !net.host && phase === 'menu') $('res').textContent = `Bạn đã ngồi vào bàn ${ban}. ${k < TABLES[ban - 1].cap ? 'Đang chờ đủ người.' : 'Ván sắp bắt đầu.'}`; if (ban && !net.host) hall?.beat(); fill();
  },
  status(t) { $('wait').textContent = t; if (ban && phase === 'menu') $('res').textContent = t; if (phase !== 'menu') say(t, 5000); },
  joined(c) { if (opp === 'net' && phase !== 'menu') { if (phase !== 'run') { seat = pick(turn); hud(); push(); } else c.send({ t: 'sync', s: { ...ser(''), bs: before.map(b => [b.x, b.z, b.on ? 1 : 0]) } }); } },
  hosted() { if (ban && opp !== 'net') practice(); hall?.beat(); },
  lost(t = 'Mất kết nối với bàn.', dead) { if (!ban) return; if ((dead === true || (dead === 'im' && !hall.board.at(ban))) && spare < SPARE) { net.leave(); spare++; openTable(); } else leaveTable(t); },
  left(bye) { hall?.beat(); if (ban) { const n = ban; setTimeout(() => { if (ban === n && net.host && !net.live() && net.list.length > 1) { net.purge(); practice(`${bye ? 'Đối thủ đã rời bàn' : 'Đối thủ mất kết nối'}. `); } }, bye ? 200 : 20000); }
    if (net.host && opp === 'net' && phase === 'aim') { const s = pick(turn); if (s !== seat) { seat = s; hud(); push(); } } },
  // from: ghế gửi tin (chủ phòng đã kiểm). Trả về true thì chủ phòng chuyển tiếp cho người khác
  data(d, from) {
    if (d.t === 'emo') { if (EMO[d.i]) say(`${clean(players[d.seat] ?? 'Khách')}: ${EMO[d.i]}`); return true; }
    if (net.host && d.t === 'again') { if (phase === 'menu' && net.names().length > 1) { if (ban) net.purge(); if (net.names().length > 1) start(game, 'net', net.names()); } return false; }
    if (net.host && (opp !== 'net' || phase === 'menu' || from !== seat)) return false;
    if (d.t === 'aim' && phase === 'aim') { tgt = num(d.g, -1e4, 1e4); power = num(d.p, 0, 1); spin = { a: num(d.a, -.5, .5), b: num(d.b, -.5, .5) }; if (hand) { cb().x = num(d.x, -L, L); cb().z = num(d.z, -W, W); } return true; }
    if (d.t === 'shot') { if (phase === 'run' && pend) { const s = pend; pend = null; load(s); } if (phase !== 'aim' || !d.s) return false; setPos(d.bs); ang = tgt = num(d.s.ang, -1e4, 1e4); shoot({ ang, v: num(d.s.v, .1, P.T.maxV), a: num(d.s.a, -.5, .5), b: num(d.s.b, -.5, .5) }); return true; }
    if (d.t === 'sync') { if (phase === 'run' && d.s?.gid === gid) pend = d.s; else load(d.s); return true; }
    return false;
  },
});
const myName = () => { const n = clean($('name').value || 'Khách'); store('name', $('name').value); return n; };
$('name').value = store('name') || '';
const showRoom = () => { $('room').hidden = false; $('link').value = net.link; };
function invite() { if (ban) leaveTable(); showRoom(); if (!net.host) { net.create(myName()); $('link').value = net.link; } }
$('share').onclick = $('choLink').onclick = async e => { try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: 'Vào đánh bida', url: net.link }); else { await navigator.clipboard.writeText(net.link); e.target.textContent = 'Đã chép link'; } } catch { $('link').select(); } };
$('swap').onclick = () => net.swap(); $('netgo').onclick = $('choDanh').onclick = () => ban ? start(TABLES[ban - 1].g, 'net', net.names()) : start(chosen === 't' ? '8' : chosen, 'net', net.names());
document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const d = { t: 'emo', i: +b.dataset.e, seat: net.me }; net.send(d); say(`${players[net.me] ?? 'Bạn'}: ${EMO[d.i]}`); });

// ---------- Điều khiển ----------
const ptr = new Map(), ray = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 1, 0), -R); let drag = null, pinch = 0;
const toTable = e => { ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); return ray.ray.intersectPlane(plane, V(0, 0, 0)); };
const cv = $('c'), dist2 = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; }, aimAt = p => { const c = cb(); if (p && Math.hypot(p.x - c.x, p.z - c.z) > R) ang = Math.atan2(p.z - c.z, p.x - c.x); };
cv.onpointerdown = e => { wake(); cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptr.size === 2) { pinch = dist2(); drag = null; return; } if (!mine()) return; const p = toTable(e), c = cb(); drag = hand && p && Math.hypot(p.x - c.x, p.z - c.z) < R * 2.2 ? 'ball' : 'aim'; if (drag === 'aim' && topView) aimAt(p); };
cv.onpointermove = e => {
  const o = ptr.get(e.pointerId); if (!o) return; const dx = e.clientX - o.x, dy = e.clientY - o.y; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptr.size === 2) { const d = dist2(); zoom = num(zoom * pinch / d, .45, 1.8); pinch = d; return; } if (!mine() || !drag) return; const c = cb();
  if (drag === 'ball') { const p = toTable(e); if (p) { const x = num(p.x, R - L, brk ? -L / 2 : L - R), z = num(p.z, R - W, W - R); if (freeAt(x, z, c)) { c.x = x; c.z = z; } } }
  else if (topView) aimAt(toTable(e)); else { ang += dx * Math.min(.0045, .0009 + Math.abs(dx) * .0004); pitch = num(pitch + dy * .003, .1, 1.2); }
};
cv.onpointerup = cv.onpointercancel = e => { ptr.delete(e.pointerId); drag = null; };
cv.addEventListener('wheel', e => { zoom = num(zoom * (1 + e.deltaY * .0008), .45, 1.8); }, { passive: true });
addEventListener('keydown', e => { if (!mine()) return; const k = e.shiftKey ? .0004 : .004; if (e.key === 'ArrowLeft') ang -= k; if (e.key === 'ArrowRight') ang += k; });
let y0 = null; const pow = $('pow'), setPow = v => { power = v; $('fill').style.height = v * 100 + '%'; $('pt').textContent = v ? Math.round(v * 100) + '%' : 'Kéo xuống rồi thả'; };
pow.onpointerdown = e => { wake(); if (!mine()) return; y0 = e.clientY; pow.setPointerCapture(e.pointerId); };
pow.onpointermove = e => { if (y0 !== null) setPow(num((e.clientY - y0) / (pow.clientHeight * .8), 0, 1)); };
pow.onpointerup = () => { if (y0 === null) return; y0 = null; const p = power; setPow(0); if (p > .02 && mine()) { const s = { ang, v: .25 + (P.T.maxV - .25) * p ** 1.6, ...spin }; if (opp === 'net') net.send({ t: 'shot', s, bs: pos() }); shoot(s); } };
pow.onpointercancel = () => { y0 = null; setPow(0); };
const sp = $('spin'); function dot() { $('dot').style.left = 50 + spin.a * 80 + '%'; $('dot').style.top = 50 - spin.b * 80 + '%'; }
sp.onpointerdown = sp.onpointermove = e => { if (!mine() || (e.type === 'pointermove' && !e.buttons)) return; sp.setPointerCapture(e.pointerId); const r = sp.getBoundingClientRect(); let a = ((e.clientX - r.left) / r.width - .5) / .8, b = (.5 - (e.clientY - r.top) / r.height) / .8; const m = Math.hypot(a, b); if (m > .5) { a *= .5 / m; b *= .5 / m; } spin = { a, b }; dot(); };
sp.ondblclick = () => { if (mine()) { spin = { a: 0, b: 0 }; dot(); } };
$('view').onclick = () => { topView = !topView; $('view').textContent = topView ? 'Nhìn 3D' : 'Nhìn trên'; };
// luật ngắm: mặc định không kẻ. Qua mạng thì theo chủ phòng, chốt lúc vào ván
let wantLine = store('line') === '1'; const setLineRule = v => { wantLine = v; store('line', v ? 1 : 0); if (opp !== 'net' && !ban) guide = v; document.querySelectorAll('[data-l]').forEach(b => b.ariaPressed = (b.dataset.l === '1') === v); };
document.querySelectorAll('[data-l]').forEach(b => b.onclick = () => setLineRule(b.dataset.l === '1')); setLineRule(wantLine);
// ---------- Quán: chọn bàn, ngồi, chờ, rời ----------
function practice(why = '') { start(TABLES[ban - 1].g, 'solo', [myName()]); say(`${why}Đang chờ người ngồi vào. Tập bi trong lúc chờ nhé.`, 6000); hall?.beat(); drawHall(); fill(); }
let counting = 0;
function fill() { // đủ người thì tự vào ván
  if (!ban || !net.host) return; const cap = TABLES[ban - 1].cap, k = net.names().length, ready = () => ban && net.host && opp !== 'net' && net.list.length >= cap && net.list.every((_, i) => net.online(i));
  $('choT').textContent = `Bàn ${ban}: ${k}/${cap} người`; $('choDanh').hidden = k < 2 || k >= cap; hall?.beat(); drawHall();
  if (ready() && !counting) { say(`${net.names().slice(1).map(clean).join(', ')} đã ngồi vào. Ván bắt đầu sau 3 giây.`, 3000); counting = setTimeout(() => { counting = 0; if (ready()) start(TABLES[ban - 1].g, 'net', net.names()); }, 3000); }
}
let spare = 0; const openTable = () => { const n = ban, k = spare, c = codeOf(n, k); net.create(myName(), { code: c, cap: TABLES[n - 1].cap, taken: () => ban === n && spare === k && net.join(c, myName()) }); };
function sit(n, k = 0) {
  wake(); if (ban === n) return phase === 'menu' ? 0 : $('menu').hidden = true; leaveTable(); ban = n; const t = TABLES[n - 1], v = hall.board.at(n); spare = v ? v.k : k; phase = 'menu'; opp = 'solo'; local++; $('room').hidden = true;
  world.setCloth(CLOTH[t.g]); showMenu(`Đang ngồi vào bàn ${n}…`); $('again').hidden = true; hud(); drawHall(); $('menu').scrollTo({ top: 0, behavior: 'smooth' });
  if (v) net.join(codeOf(n, spare), myName()); else openTable();
}
function leaveTable(t = '') { clearTimeout(counting); counting = 0; const had = ban; ban = 0; net.leave(); $('room').hidden = true; if (!had) return; world.setCloth(clothI); opp = 'solo'; phase = 'menu'; gid = 0; local++; hud(); showMenu(t); hall?.send({ b: 0 }); drawHall(); }
$('leave').onclick = $('leave2').onclick = () => leaveTable();
const CLOTH = { 8: 0, 9: 1, d: 2, 3: 3, l: 3 }; let hall = null, drawn = '';
function drawHall() {
  if (!hall) return; const me = ban && net.host ? net.names() : null, key = JSON.stringify([ban, me, hall.ok > 0, hall.board.people(), [...hall.board.t].map(([k, v]) => [k, v.names, v.on])]); if (key === drawn) return; drawn = key;
  $('dong').textContent = hall.ok < 1 ? 'Đang mở cửa quán…' : `${hall.board.people() + (net.host && ban ? net.names().length : ban ? 0 : 1)} người đang trong quán`;
  $('bans').replaceChildren(...TABLES.map((t, i) => {
    const n = i + 1, v = ban === n && me ? { names: me, on: opp === 'net' } : hall.board.at(n), names = v?.names ?? [], full = names.length >= t.cap || v?.on, b = el('button', 'ban' + (ban === n ? ' toi' : names.length && !full ? ' cho' : '')), side = k => { const s = el('span', 'ghes'); for (let j = k; j < t.cap; j += 2) s.append(el('i', names[j] ? 'ghe co' : 'ghe', names[j] ? clean(names[j]) : '')); return s; }, ni = el('span', 'ni', TITLE[t.g].replace('Bida ', ''));
    ni.style.setProperty('--n', CLOTHS[CLOTH[t.g]][1]); b.append(side(0), ni, side(1), el('span', 'ten', `Bàn ${n}`), el('span', 'tt', ban === n ? 'Bạn ngồi đây' : v?.on ? 'Đang đánh' : full ? 'Đủ người' : names.length ? 'Đang chờ, vào đi' : t.cap === 4 ? 'Trống, 2-2' : 'Trống'));
    b.disabled = full && ban !== n; b.onclick = () => sit(n); return b; }));
}
const tab = k => document.querySelectorAll('[data-t]').forEach(b => { const on = b.dataset.t === k; b.ariaPressed = on; $(b.dataset.t).hidden = !on; }); document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => tab(b.dataset.t));
hall = new Hall(() => !ban ? { b: 0 } : net.host ? { b: ban, k: spare, n: net.names(), s: opp === 'net' ? 1 : 0 } : null, () => { if (open()) drawHall(); }); drawHall();
$('quick').onclick = () => { const n = hall.board.quick(); n ? sit(n) : $('dong').textContent = 'Quán đang kín bàn, chờ một lát nhé.'; };
$('home').onclick = () => { showMenu(''); drawHall(); }; $('resume').onclick = () => $('menu').hidden = true;
$('again').onclick = () => opp !== 'net' ? start(game, opp, players) : net.host ? start(game, 'net', net.names()) : net.send({ t: 'again' });
document.querySelectorAll('[data-g]').forEach(b => b.onclick = () => pickGame(b.dataset.g));
document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { if (ban) leaveTable(); const m = b.dataset.m, n = $('name').value ? myName() : 'Bạn'; if (m === 'net') return invite(); if (m > 0) { level = +m; start(chosen, 'ai', [n, 'Máy']); } else if (m === 'solo') start(chosen, 'solo', [n]); else start(chosen, m, (m === '22' ? [1, 2, 3, 4] : [1, 2]).map(i => 'Người ' + i)); });
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 58 : 42; cam.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();

// ---------- Vòng lặp ----------
let ratio = Math.min(devicePixelRatio, 2), frames = 0, slow = 0, last = performance.now(), acc = 0, sent = 0, sentKey = ''; const DT = 1 / 1000, cp = V(-2.7, 1, 1.4), ct = V(0, 0, 0), ax = V(0, 0, 0), dq = new THREE.Quaternion();
// Máy quay: điểm nhìn, hướng vòng, độ cao, khoảng cách. Mỗi số đi bằng lò xo tắt dần nên không bao giờ bẻ gắt,
// và quay VÒNG quanh bàn chứ không đi thẳng xuyên qua bàn.
const eye = Array(6).fill(0), eyeV = Array(6).fill(0); let want = null, lag = .3, lampA = 1;
const orbit = (tx, ty, tz, az, el, d) => [tx, ty, tz, az, el, Math.log(d)], look = (p, t) => { const x = p.x - t.x, y = p.y - t.y, z = p.z - t.z, d = Math.hypot(x, y, z); return orbit(t.x, t.y, t.z, Math.atan2(z, x), Math.asin(y / d), d); };
function moveCam(now, dt, c, dx, dz, aiming) {
  const tall = cam.aspect < 1, first = !want; let to = .3;
  if (phase === 'menu') { const a = now * .00007 + 2.6; want = look(V(2.75 * Math.cos(a), .75, 2.35 * Math.sin(a)), V(0, .12, 0)); to = .55; }
  else if (topView) { const t = Math.tan(cam.fov * Math.PI / 360), h = tall ? Math.max(1.62 / t, 1.22 / t / cam.aspect) : Math.max(1 / t, 1.75 / t / cam.aspect); want = orbit(0, 0, 0, tall ? Math.PI : Math.PI / 2, 1.568, h * Math.min(1.2, zoom)); }
  else if (phase === 'run' && swing < .3) to = lag; // đứng yên theo cú ra cơ
  else if (aiming) { const d = .9 * zoom; want = look(V(c.x - dx * d * Math.cos(pitch), .06 + d * Math.sin(pitch), c.z - dz * d * Math.cos(pitch)), V(c.x + dx * .4, .05, c.z + dz * .4)); to = drag ? .045 : .3; }
  else { const d = tall ? 2.6 : 2.05; want = look(V(-dx * d, 1.3, -dz * d), V(0, -.03, 0)); to = .5; }
  want[3] = eye[3] + Math.atan2(Math.sin(want[3] - eye[3]), Math.cos(want[3] - eye[3]));
  lag += (to - lag) * (1 - Math.exp(-dt * 12)); const w = 2 / lag, e = Math.exp(-w * dt);
  for (let i = 0; i < 6; i++) { if (first) { eye[i] = want[i]; continue; } const x = eye[i] - want[i], q = (eyeV[i] + w * x) * dt; eyeV[i] = (eyeV[i] - w * q) * e; eye[i] = want[i] + (x + q) * e; }
  const d = Math.exp(eye[5]), h = d * Math.cos(eye[4]); ct.set(eye[0], eye[1], eye[2]); cp.set(ct.x + h * Math.cos(eye[3]), ct.y + d * Math.sin(eye[4]), ct.z + h * Math.sin(eye[3]));
  const hide = topView || phase === 'run' || (cp.y > .7 && Math.abs(cp.x) < 1.7 && Math.abs(cp.z) < 1.1); lampA += ((hide ? 0 : 1) - lampA) * (1 - Math.exp(-dt * 7)); world.lampFade(lampA); // đèn mờ dần, không biến mất cái phụt
  cam.near = cp.y > 2.25 ? cp.y - 1 : .02; cam.updateProjectionMatrix();
}
function frame(now) {
  requestAnimationFrame(frame); const gap = now - last, dt = Math.min(.05, gap / 1000); last = now;
  if (gap < 250) { slow += gap; if (++frames === 90) { if (slow / 90 > 24 && ratio > .8) { ratio = Math.max(.8, ratio * .8); renderer.setPixelRatio(ratio); resize(); } frames = slow = 0; } } // máy yếu thì giảm độ nét dần
  if (ticking && !open()) { clock += dt; const c = document.querySelector('.clk'); if (c) c.textContent = time(clock); }
  if (swing < 9) { const was = swing; swing += dt; if (was < 0 && swing >= 0) { snd('co', .25 + hitV * .11, cb()); navigator.vibrate?.(12); } }
  if (phase === 'run' && swing >= 0) { acc += dt; while (acc >= DT) { P.step(bs, DT, onEv); acc -= DT; } if (!P.moving(bs)) settle(); }
  rollSnd();
  if (opp === 'net' && phase === 'aim') {
    if (seat !== net.me) ang += Math.atan2(Math.sin(tgt - ang), Math.cos(tgt - ang)) * Math.min(1, dt * 12);
    else if (now - sent > 70) { const c = cb(), d = { t: 'aim', g: ang, p: power, a: spin.a, b: spin.b, x: c.x, z: c.z }, k = JSON.stringify(d); if (k !== sentKey) { sentKey = k; sent = now; net.send(d); } }
  }
  bs.forEach((b, i) => { const m = meshes[i], u = m.userData; u.ao.visible = b.on;
    if (b.on) { m.visible = true; m.position.set(b.x, R, b.z); u.ao.position.set(b.x, .0009, b.z); ax.set(b.wx, b.wy, b.wz); const w = ax.length(); if (w > .01 && swing >= 0) m.quaternion.premultiply(dq.setFromAxisAngle(ax.divideScalar(w), w * dt)); }
    else if (u.drop) { u.drop += dt; m.position.x += (u.p.x - m.position.x) * .2; m.position.z += (u.p.z - m.position.z) * .2; m.position.y = R - 4.9 * u.drop ** 2; m.visible = m.position.y > -.13; } else m.visible = false; });
  const c = cb(), dx = Math.cos(ang), dz = Math.sin(ang), aiming = phase === 'aim' || phase === 'ai'; cue.visible = aiming || (phase === 'run' && swing < .6);
  if (cue.visible && !aiming) { // lao vào bi, đẩy theo rồi rút về
    const e = .085, go = .03 + hitV * .016, k = swing < 0 ? 1 + swing / .1 : 0, back = swing < 0 ? back0 + (R - back0) * k * k : swing < .1 ? R - go * Math.sin(swing / .1 * Math.PI / 2) : R - go + (go + .3) * ((swing - .1) / .5) ** 2, x = Math.cos(cueAng), z = Math.sin(cueAng);
    cue.position.set(cueAt[0] - x * back - z * cueSpin.a * R, R + cueSpin.b * R + Math.max(0, back) * e + Math.max(0, swing - .1) * .12, cueAt[1] - z * back + x * cueSpin.a * R); cue.rotation.set(0, Math.PI - cueAng, e, 'YXZ'); }

  if (aiming) { const back = R + .012 + power * .28, e = .085; cue.position.set(c.x - dx * back - dz * spin.a * R, R + spin.b * R + back * e, c.z - dz * back + dx * spin.a * R); cue.rotation.set(0, Math.PI - ang, e, 'YXZ'); }
  $('pow').style.opacity = $('spin').style.opacity = mine() ? 1 : .35; drawGuide();
  moveCam(now, dt, c, dx, dz, aiming);
  cam.position.copy(cp); cam.lookAt(ct); renderer.render(scene, cam);
}
// Tab bị ẩn thì trình duyệt ngừng gọi frame: tính nốt cú đánh để cả phòng không phải chờ
setInterval(() => { if (opp !== 'net' || phase !== 'run' || performance.now() - last < 900) return; swing = 9; for (let i = 0; i < 40000 && P.moving(bs); i++) P.step(bs, DT, onEv); acc = 0; if (!P.moving(bs)) settle(); }, 1000);
setTable(); pickGame('8'); hud(); for (const i of ['ctl', 'cho', 'emo']) $(i).hidden = false; // vẽ mờ sẵn lớp nút để lần đầu vào ván không khựng
// Nạp xong ảnh thì đẩy hết lên card hình trước rồi mới hiện bàn, để lúc chơi không khựng
let shown = false; const reveal = () => { if (shown) return; shown = true; try { wakeBrain(); } catch {}  const off = []; scene.traverse(o => { if (!o.visible) { off.push(o); o.visible = true; } o.userData.fc = o.frustumCulled; o.frustumCulled = false; }); renderer.render(scene, cam); scene.traverse(o => o.frustumCulled = o.userData.fc); off.forEach(o => o.visible = false); scene.traverse(o => { for (const k of ['map', 'normalMap']) if (o.material?.[k]?.image) renderer.initTexture(o.material[k]); }); requestAnimationFrame(frame); setTimeout(() => { $('c').style.opacity = 1; $('load').hidden = true; document.body.classList.remove('warm'); hud(); }, 400); };
THREE.DefaultLoadingManager.onLoad = () => setTimeout(reveal); setTimeout(reveal, 15000);
const code = new URLSearchParams(location.search).get('phong');
if (tableOf(code)) { $('res').textContent = `Bạn được mời vào bàn ${tableOf(code)}. Nhập tên rồi ngồi vào.`; $('quick').textContent = `Ngồi vào bàn ${tableOf(code)}`; const q = $('quick').onclick; $('quick').onclick = () => { $('quick').onclick = q; $('quick').textContent = 'Vào chơi ngay'; sit(tableOf(code), spareOf(code)); }; }
else if (code && /^[a-z0-9]{8}$/.test(code)) { tab('rieng'); $('pick').hidden = true; $('room').hidden = false; $('linkrow').hidden = true; $('join').hidden = false; $('wait').textContent = 'Bạn được mời vào đánh bida. Nhập tên rồi vào phòng.'; $('join').onclick = () => { wake(); $('join').hidden = true; net.join(code, myName()); }; }
window.bida = { get s() { return { phase, game, opp, turn, seat, players, groups, score, bs, guide, line: l1.visible, me: net.me, eye: [...cp, ...ct], prog: renderer.info.programs.length, ready: shown, ban, host: net.host, people: hall.board.people() }; } }; // để kiểm tra tự động
