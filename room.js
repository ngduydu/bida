// Dựng hình: bàn, bi, cơ, đèn đặt trong ảnh 360° của một phòng bida thật (Poly Haven, CC0).
import * as THREE from './vendor/three.module.min.js';
import { RGBELoader } from './vendor/RGBELoader.js';
import { GroundedSkybox } from './vendor/GroundedSkybox.js';
import * as P from './engine.js';
const { R, L, W } = P, FLOOR = -.78, PI = Math.PI;
export const CLOTHS = [['Xanh lá', '#17694b'], ['Xanh dương', '#1d5f8f'], ['Đỏ rượu', '#7a2331'], ['Than', '#363c42']];
export const COL = ['#f8f3e4', '#efb70f', '#1a4db8', '#d4231f', '#59288c', '#ee6c12', '#0f7a45', '#84191f', '#101010'];

const tex = (w, h, draw, color = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (color) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const rnd = (a, b) => a + Math.random() * (b - a);
const grain = (g, w, h, base, lines, dark, light) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < lines; i++) { g.strokeStyle = Math.random() < .55 ? dark : light; g.lineWidth = rnd(.5, 2.2); g.beginPath(); const y = rnd(0, h), k = rnd(-7, 7); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + k, w * .7, y - k, w, y); g.stroke(); } };

export function build(renderer) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0908);
  const photo = (f, color, done) => { const t = new THREE.TextureLoader().load('img/' + f, done); if (color) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t; };
  const add = (geo, mat, x = 0, y = 0, z = 0, o = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = o.recv ?? true; m.castShadow = o.cast ?? false; (o.to || scene).add(m); return m; };
  const std = o => new THREE.MeshStandardMaterial(o), phy = o => new THREE.MeshPhysicalMaterial(o);

  // Ánh sáng lấy từ ảnh HDR của phòng. Bi có bản riêng, thêm mặt nỉ bên dưới và đèn chụp bên trên để soi bóng như thật
  const TURN = .19, pm = new THREE.PMREMGenerator(renderer), envS = new THREE.Scene(), balls = []; let hdr = null, envBall = null, cubeRT = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType }), cubeCam = new THREE.CubeCamera(.02, 50, cubeRT), clothC = new THREE.Color();
  const envFelt = new THREE.Mesh(new THREE.PlaneGeometry(2 * L, 2 * W), new THREE.MeshBasicMaterial()), envRail = new THREE.Mesh(new THREE.PlaneGeometry(2 * L + .36, 2 * W + .36), new THREE.MeshBasicMaterial({ color: 0x3a1608 }));
  envFelt.rotation.x = envRail.rotation.x = -PI / 2; envFelt.position.y = -.09; envRail.position.y = -.1; envS.add(envFelt, envRail);
  for (const x of [-.85, 0, .85]) { const m = new THREE.Mesh(new THREE.CircleGeometry(.2, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(17, 14, 10) })); m.rotation.x = PI / 2; m.position.set(x, 1.15, 0); envS.add(m); }
  const bake = () => { if (!hdr) return; envFelt.material.color.copy(clothC).multiplyScalar(1.1); envBall?.dispose(); cubeCam.update(renderer, envS); envBall = pm.fromCubemap(cubeRT.texture); for (const m of balls) { m.envMap = envBall.texture; m.needsUpdate = true; } };
  new RGBELoader().load('img/phong.hdr', t => { hdr = t; const g = new THREE.SphereGeometry(20, 64, 32); g.scale(1, 1, -1); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t })); m.rotation.y = TURN; envS.add(m);
    const own = envS.children.filter(o => o !== m); own.forEach(o => o.visible = false); scene.environment = pm.fromScene(envS, 0, .02, 50).texture; own.forEach(o => o.visible = true); scene.environmentIntensity = .42; bake(); });
  photo('phong.webp', true, t => { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; const h = 1.7, sky = new GroundedSkybox(t, h, 8, 96); sky.material.color.setScalar(.55); sky.material.toneMapped = false; sky.position.y = FLOOR + h; sky.rotation.y = TURN; scene.add(sky); });
  for (const x of [-.7, .7]) { // đèn chính trên bàn
    const s = new THREE.SpotLight(0xffedd2, 12, 6, .92, 1, 1.9); s.position.set(x, 1.75, 0); s.target.position.set(x * .85, 0, 0);
    s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.radius = 7; s.shadow.bias = -.0003; s.shadow.normalBias = .002; s.shadow.camera.near = .5; s.shadow.camera.far = 4; scene.add(s, s.target);
  }
  // ---------- Vật liệu bàn ----------
  const cloth = phy({ map: photo('ni.webp', true), normalMap: photo('ni-n.webp'), normalScale: new THREE.Vector2(.9, .9), roughness: 1, sheen: .22, sheenRoughness: .8, specularIntensity: .12, side: THREE.DoubleSide });
  for (const t of [cloth.map, cloth.normalMap]) t.repeat.set(4.5, 4.5);
  const woodTex = photo('go.webp', true), wood = phy({ map: woodTex, color: 0xb59a90, roughness: .55, specularIntensity: .35, clearcoat: .16, clearcoatRoughness: .3 });
  const rail = wood.clone(); // vân gỗ chạy dọc theo từng thành, ghép chéo ở góc
  rail.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec2 q = vMapUv; if (abs(q.x) - ${L} > abs(q.y) - ${W}) q = q.yx; diffuseColor *= texture2D(map, q * vec2(1.1, 1.6));`); };
  const brass = std({ color: 0xc99a4b, metalness: 1, roughness: .28 }), dark = std({ color: 0x070605, roughness: .85, side: THREE.DoubleSide, envMapIntensity: .15 });
  const leather = std({ color: 0x14100e, roughness: .5 }), pearl = std({ color: 0xf3ead4, roughness: .25 });

  function outline(outer) { // viền thành bàn (outer) hoặc mặt nỉ khoét lỗ
    const pts = [], full = outer ? 0 : 2 * PI, k = Math.asin(.015 / .062), m = Math.asin(.012 / .055), at = (x, z) => P.POCKETS.find(p => p.sx === x && p.sz === z);
    const arc = (p, a, b) => { for (let i = 0; i <= 24; i++) { const t = a + (b - a) * i / 24; pts.push(new THREE.Vector2(p.x + p.r * Math.cos(t), p.z + p.r * Math.sin(t))); } };
    arc(at(0, 1), PI + m, -m + full); arc(at(1, 1), PI - k, -PI / 2 + k + full); arc(at(1, -1), PI / 2 - k, -PI + k + full);
    arc(at(0, -1), m, -PI - m + full); arc(at(-1, -1), -k, -1.5 * PI + k + full); arc(at(-1, 1), -PI / 2 - k, -2 * PI + k + full);
    return pts;
  }
  const rect = (a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]].map(p => new THREE.Vector2(...p));
  const flat = (to, shape, depth, y, mat, bevel) => { const m = add(new THREE.ExtrudeGeometry(shape, { depth, curveSegments: 20, bevelEnabled: !!bevel, bevelSize: .009, bevelThickness: .009, bevelOffset: -.009, bevelSegments: 4 }), mat, 0, y, 0, { to, cast: true }); m.rotation.x = PI / 2; return m; };
  function cushion(to, [a, b, c, d]) { // băng có mép vát như thật
    const mid = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], rows = [[mid(a, d, .4), mid(b, c, .4), 0], [a, b, .029], [a, b, .036], [mid(a, d, .22), mid(b, c, .22), .0405], [d, c, .0425]], v = [], uv = [];
    const put = (p, y) => { v.push(p[0], y, p[1]); uv.push(p[0], p[1]); };
    for (let i = 0; i < 4; i++) { const [p, q, y] = rows[i], [r, s, z] = rows[i + 1]; put(p, y); put(q, y); put(s, z); put(p, y); put(s, z); put(r, z); }
    for (const e of [0, 1]) for (let i = 1; i < 4; i++) { put(rows[0][e], 0); put(rows[i][e], rows[i][2]); put(rows[i + 1][e], rows[i + 1][2]); }
    for (const e of [0, 1]) { put(rows[0][e], 0); put(rows[4][e], .0425); put(rows[4][e], 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); add(g, cloth, 0, 0, 0, { to, cast: true });
  }
  const pool = new THREE.Group(), carom = new THREE.Group(); scene.add(pool, carom);
  const D = P.DEPTH, frame = hole => { const s = new THREE.Shape(), a = L + .18, b = W + .18, r = .085; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); s.holes.push(new THREE.Path(hole)); return s; };
  flat(pool, new THREE.Shape(outline(false)), .02, 0, cloth); flat(pool, frame(outline(true)), .15, .036, rail, true); P.CUSHIONS.forEach(c => cushion(pool, c));
  flat(carom, new THREE.Shape(rect(L + D, W + D)), .02, 0, cloth); flat(carom, frame(rect(L + D, W + D)), .15, .036, rail, true);
  for (const s of [-1, 1]) { cushion(carom, [[-L, s * W], [L, s * W], [L + D, s * (W + D)], [-L - D, s * (W + D)]]); cushion(carom, [[s * L, -W], [s * L, W], [s * (L + D), W + D], [s * (L + D), -W - D]]); }
  for (const p of P.POCKETS) {
    add(new THREE.CylinderGeometry(p.r, p.r * .86, .16, 32, 1, true), dark, p.x, -.079, p.z, { to: pool }); add(new THREE.CircleGeometry(p.r, 28), dark, p.x, -.155, p.z, { to: pool }).rotation.x = -PI / 2;
    const span = p.sx ? 1.28 * PI : 1.1 * PI, g = new THREE.TorusGeometry(p.r + .005, .0115, 14, 48, span); g.rotateZ(Math.atan2(p.sz, p.sx) - span / 2); g.scale(1, 1, .6);
    add(g, leather, p.x, .044, p.z, { to: pool, cast: true }).rotation.x = PI / 2;
    add(new THREE.CylinderGeometry(p.r - .0015, p.r - .0015, .05, 40, 1, true, Math.atan2(p.sx, p.sz) - span / 2, span), dark, p.x, .02, p.z, { to: pool });
    const g2 = new THREE.TorusGeometry(p.r + .0175, .0024, 8, 48, span * .93); g2.rotateZ(Math.atan2(p.sz, p.sx) - span * .93 / 2); add(g2, brass, p.x, .0455, p.z, { to: pool }).rotation.x = PI / 2;
  }
  const dia = new THREE.CylinderGeometry(.0068, .0068, .002, 4);
  for (const s of [-1, 1]) {
    for (const i of [-3, -2, -1, 1, 2, 3]) add(dia, pearl, i * L / 4, .0455, s * (W + .115)); add(dia, pearl, 0, .0455, s * (W + .115), { to: carom });
    for (const i of [-1, 0, 1]) add(dia, pearl, s * (L + .115), .0455, i * W / 2);
    for (const t of [-1, 1]) { const pts = [[.03, 0], [.062, .02], [.05, .06], [.04, .12], [.058, .3], [.085, .48], [.07, .52], [.09, .56], [.09, .6]].map(p => new THREE.Vector2(...p)); add(new THREE.LatheGeometry(pts, 28), wood, s * (L - .08), FLOOR, t * (W - .04), { cast: true }); }
  }
  { const g = new THREE.BoxGeometry(2 * L + .3, .2, 2 * W + .3), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { p.setX(i, p.getX(i) * .95); p.setZ(i, p.getZ(i) * .92); } g.computeVertexNormals(); add(g, wood, 0, -.21, 0, { cast: true }); } // thân bàn vát vào
  for (const [x, z, a] of [[L * .62, W + .12, .3], [-L * .38, -W - .12, .9]]) { const c = new THREE.Group(); c.position.set(x, .056, z); c.rotation.y = a; scene.add(c); add(new THREE.BoxGeometry(.023, .021, .023), std({ color: 0x1d4f86, roughness: .6 }), 0, 0, 0, { to: c, cast: true }); add(new THREE.CylinderGeometry(.0085, .0085, .001, 20), std({ color: 0x4f9bd6, roughness: 1 }), 0, .0108, 0, { to: c }); } // lơ
  const mark = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .22 });
  add(new THREE.PlaneGeometry(.003, 2 * W), mark, -L / 2, .0006, 0, { to: pool }).rotation.x = -PI / 2;
  for (const x of [-L / 2, 0, L / 2]) add(new THREE.CircleGeometry(.006, 20), mark, x, .0007).rotation.x = -PI / 2;

  // bóng của bàn đổ xuống thảm trong ảnh
  add(new THREE.PlaneGeometry(4.4, 3.2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: tex(256, 192, (g, w, h) => { g.filter = 'blur(16px)'; g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(46, 42, w - 92, h - 84); }) }), 0, FLOOR + .012, 0, { recv: false }).rotation.x = -PI / 2;

  // đèn chụp treo trên bàn
  const lamp = new THREE.Group(); scene.add(lamp); add(new THREE.CylinderGeometry(.013, .013, 2.1, 12), brass, 0, 1.42, 0, { to: lamp }).rotation.z = PI / 2;
  const shadeO = phy({ color: 0x0c3b2c, roughness: .3, clearcoat: 1, side: THREE.FrontSide }), shadeI = new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.BackSide }), bulb = new THREE.MeshBasicMaterial({ color: 0xfff6e2 });
  for (const x of [-.85, 0, .85]) { const g = new THREE.LatheGeometry([[.21, 0], [.2, .025], [.15, .09], [.07, .15], [.035, .19]].map(p => new THREE.Vector2(...p)), 36); g.computeVertexNormals(); add(g, shadeO, x, 1.17, 0, { to: lamp, recv: false }); const i = add(g, shadeI, x, 1.17, 0, { to: lamp, recv: false }); i.scale.setScalar(.985); add(new THREE.SphereGeometry(.045, 16, 12), bulb, x, 1.21, 0, { to: lamp, recv: false }); add(new THREE.CylinderGeometry(.016, .03, .08, 12), brass, x, 1.385, 0, { to: lamp }); add(new THREE.CylinderGeometry(.004, .004, 1, 6), brass, x, 1.92, 0, { to: lamp }); add(new THREE.TorusGeometry(.21, .004, 6, 40), brass, x, 1.17, 0, { to: lamp }).rotation.x = PI / 2; }

  const lampM = new Map(); lamp.traverse(o => { if (o.material) { if (!lampM.has(o.material)) { const m = o.material.clone(); m.transparent = true; lampM.set(o.material, m); } o.material = lampM.get(o.material); } });
  // ---------- Bi ----------
  const ballTex = (n, solid) => tex(1024, 512, (g, w, h) => {
    g.fillStyle = solid || COL[0]; g.fillRect(0, 0, w, h);
    if (solid || !n) { g.fillStyle = solid === '#d4231f' ? '#f8f3e4' : '#c8322b'; for (const x of [0, .25, .5, .75, 1]) { g.beginPath(); g.arc(x * w, h / 2, 14, 0, 7); g.fill(); } return; }
    g.fillStyle = COL[n > 8 ? n - 8 : n]; n > 8 ? g.fillRect(0, h * .26, w, h * .48) : g.fillRect(0, 0, w, h);
    for (const x of [.25, .75]) { g.fillStyle = COL[0]; g.beginPath(); g.arc(x * w, h / 2, 76, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = '800 92px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x * w, h / 2 + 5); if (n === 6 || n === 9) g.fillRect(x * w - 24, h / 2 + 42, 48, 7); }
  });
  const geo = new THREE.SphereGeometry(R, 72, 48), aoTex = tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,.85)'); r.addColorStop(.3, 'rgba(0,0,0,.5)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const aoM = new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false }), aoG = new THREE.PlaneGeometry(R * 3.1, R * 3.1); aoG.rotateX(-PI / 2);
  const ballM = t => { const m = phy({ map: t, roughness: .06, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: .75 }); balls.push(m); return m; };
  const mk = t => { const m = add(geo, ballM(t), 0, R, 0, { cast: true }); m.quaternion.random(); m.userData = { drop: 0, ao: add(aoG, aoM, 0, .0009, 0, { recv: false }) }; return m; };
  const poolBalls = Array.from({ length: 16 }, (_, n) => mk(ballTex(n))), caromBalls = [ballTex(0), ballTex(0, '#f0b90f'), ballTex(0, '#d4231f')].map(mk);

  // ---------- Cơ ----------
  const cue = new THREE.Group(); scene.add(cue);
  const shaft = tex(256, 1024, (g, w, h) => { g.fillStyle = '#d9b987'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const x = rnd(0, w); g.strokeStyle = Math.random() < .6 ? 'rgba(120,74,30,.16)' : 'rgba(255,240,208,.2)'; g.lineWidth = rnd(.5, 2); g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rnd(-6, 6), h * .3, x + rnd(-6, 6), h * .7, x + rnd(-4, 4), h); g.stroke(); } for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(96,56,20,.3)'; g.fillRect(rnd(0, w), rnd(0, h), 1, rnd(5, 18)); } });
  // tay cơ: gỗ sẫm ghép 4 mũi nhọn viền ngà, xanh như cơ ghép thật
  const points = tex(1024, 1024, (g, w, h) => { grain(g, w, h, '#5a2a12', 0, '', ''); for (let i = 0; i < 700; i++) { const x = rnd(0, w); g.strokeStyle = Math.random() < .6 ? 'rgba(20,7,2,.35)' : 'rgba(190,110,56,.2)'; g.lineWidth = rnd(1, 4); g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rnd(-14, 14), h * .3, x + rnd(-14, 14), h * .7, x, h); g.stroke(); }
    for (let k = 0; k < 8; k++) { const long = k % 2 === 0, tip = long ? h * .1 : h * .42, x = (k + .5) * w / 8; for (const [half, c] of [[62, '#efe3c6'], [54, '#1c5f8c'], [46, '#efe3c6'], [39, '#0e0b0a']]) { g.fillStyle = c; g.beginPath(); g.moveTo(x, tip + (62 - half) * 8); g.lineTo(x + half, h); g.lineTo(x - half, h); g.fill(); } } });
  const linen = tex(256, 512, (g, w, h) => { g.fillStyle = '#10151b'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { g.fillStyle = Math.random() < .3 ? '#b9b4a4' : y % 8 ? '#1f2933' : '#2c3945'; g.fillRect(x, y, 3, 2); } }); linen.repeat.set(2, 5);
  const ring = [{ color: 0xe9e6df, metalness: 1, roughness: .18 }, .006], ivory = { color: 0xf1ead8, roughness: .25, clearcoat: 1 }, ebony = { color: 0x0b0908, roughness: .2, clearcoat: 1 }; let cx = 0;
  for (const [r1, r2, len, o] of [[.0052, .006, .002, { color: 0x2f79b5, roughness: 1 }], [.006, .0063, .009, { color: 0x3a4f63, roughness: .9 }], [.0063, .0065, .024, ivory], [.0065, .0102, .69, { map: shaft, roughness: .32, clearcoat: .5, clearcoatRoughness: .2 }], [.0103, .0103, .004, ebony], [.0104, .0104, ring[1], ring[0]], [.0104, .0105, .014, ebony], [.0106, .0106, .003, ring[0]], [.0105, .0119, .3, { map: points, roughness: .2, clearcoat: 1, clearcoatRoughness: .04 }], [.012, .012, .005, ring[0]], [.0119, .0134, .24, { map: linen, bumpMap: linen, bumpScale: .4, roughness: .85 }], [.0135, .0135, .005, ring[0]], [.0134, .0145, .11, ebony], [.0146, .0146, .008, ivory], [.0146, .0146, .003, ring[0]], [.0145, .0147, .03, ebony], [.0145, .0125, .022, { color: 0x111111, roughness: .85 }]]) {
    const m = add(new THREE.CylinderGeometry(r2, r1, len, 32), phy(o), cx + len / 2, 0, 0, { to: cue, cast: true }); m.rotation.z = -PI / 2; cx += len; }

  return { scene, cue, lampFade(a) { lamp.visible = a > .02; for (const m of lampM.values()) m.opacity = a; }, poolBalls, caromBalls,
    setTable(isPool) { pool.visible = isPool; carom.visible = !isPool; for (const b of [...poolBalls, ...caromBalls]) b.visible = b.userData.ao.visible = false; },
    setCloth(i) { cloth.color.set(CLOTHS[i][1]); cloth.sheenColor.set(CLOTHS[i][1]).lerp(new THREE.Color(1, 1, 1), .25); clothC.set(CLOTHS[i][1]); bake(); } };
}
