// Sảnh: 12 bàn cố định. Chủ bàn cứ 5 giây báo "bàn tôi có ai" lên một kênh chung (MQTT qua WebSocket), ai mở sảnh thì nghe kênh đó.
// Kênh chỉ mang số bàn và biệt danh. Ván đấu đi thẳng giữa các máy (net.js). ponytail: máy chủ công cộng miễn phí, đông người thì thay bằng máy chủ riêng.
const URLS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'], TOPIC = 'ngduydu-bida/v1/quan', OLD = 16000;
const T = (g, cap = 2) => ({ g, cap });
export const TABLES = [T('8'), T('8'), T('9'), T('8'), T('3'), T('9'), T('8', 4), T('d'), T('8', 4), T('l'), T('9', 4), T('8')];
// Mã bàn = số bàn + 100 x mã phụ. Chủ bàn rớt mạng thì máy chủ PeerJS còn giữ mã cũ một lúc, người sau dùng mã phụ kế tiếp.
export const SPARE = 3, codeOf = (n, k = 0) => 'ban' + String(k * 100 + n).padStart(5, '0'), spareOf = c => /^ban00[0-3]\d\d$/.test(c) ? +c[5] : 0, tableOf = c => { const n = /^ban00[0-3]\d\d$/.test(c) ? +c.slice(6) : 0; return TABLES[n - 1] ? n : 0; };
const enc = new TextEncoder(), dec = new TextDecoder(), str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
const packet = (type, body) => { const len = []; let n = body.length; do { let d = n % 128; n = n / 128 | 0; if (n) d |= 128; len.push(d); } while (n); return new Uint8Array([type, ...len, ...body]); };
export const publish = s => packet(0x30, [...str(TOPIC), ...enc.encode(s)]);
export function parse(buf, got) { // trả về phần thừa chưa đủ một gói
  let i = 0; while (i + 2 <= buf.length) { let len = 0, k = i + 1, m = 1, b; do { if (k >= buf.length) return buf.slice(i); b = buf[k++]; len += (b & 127) * m; m *= 128; } while (b & 128 && m < 3e8); if (k + len > buf.length) return buf.slice(i);
    if (buf[i] >> 4 === 3) { const t = buf[k] << 8 | buf[k + 1]; got(dec.decode(buf.slice(k + 2 + t + (buf[i] & 6 ? 2 : 0), k + len))); } else if (buf[i] >> 4 === 2) got(null); i = k + len; }
  return buf.slice(i);
}
export class Board { // sổ ghi bàn nào có ai; tin từ người lạ nên cái gì cũng kiểm
  constructor() { this.t = new Map(); this.p = new Map(); }
  put(d, now = Date.now()) {
    if (!d || typeof d.id !== 'string' || !/^[a-z0-9]{8}$/.test(d.id)) return; const n = d.b | 0;
    for (const [k, v] of this.t) if (v.id === d.id && k !== n) this.t.delete(k);
    if (d.x) { this.t.forEach((v, k) => v.id === d.id && this.t.delete(k)); this.p.delete(d.id); return; }
    this.p.set(d.id, now); if (this.p.size > 3000) this.p.clear();
    const T = TABLES[n - 1], cur = this.t.get(n); if (!T || !Array.isArray(d.n) || !d.n.length || (cur && cur.id !== d.id && now - cur.at < OLD)) return;
    this.t.set(n, { id: d.id, at: now, on: !!d.s, k: Math.min(SPARE, Math.max(0, d.k | 0)), names: d.n.slice(0, T.cap).map(x => String(x).replace(/\s+/g, ' ').trim().slice(0, 14) || 'Khách') });
  }
  tidy(now = Date.now()) { this.t.forEach((v, k) => now - v.at > OLD && this.t.delete(k)); this.p.forEach((v, k) => now - v > OLD && this.p.delete(k)); }
  at(n) { return this.t.get(n); }
  people() { let n = 0; this.p.forEach((_, id) => { if (![...this.t.values()].some(v => v.id === id)) n++; }); this.t.forEach(v => n += v.names.length); return n; }
  quick() { let best = 0; this.t.forEach((v, k) => { const c = TABLES[k - 1].cap; if (!v.on && v.names.length < c && (!best || c - v.names.length < TABLES[best - 1].cap - this.at(best).names.length)) best = k; }); return best || TABLES.findIndex((t, i) => t.cap === 2 && !this.t.has(i + 1)) + 1 || TABLES.findIndex((_, i) => !this.t.has(i + 1)) + 1; }
}
export class Hall {
  constructor(mine, changed) { // mine(): bàn của tôi, null là đang ngồi ghế khách
    this.id = Math.random().toString(36).slice(2, 10).padEnd(8, '0'); this.mine = mine; this.changed = changed; this.board = new Board(); this.ws = []; this.ok = 0;
    URLS.forEach((u, i) => this.dial(u, i)); setInterval(() => this.beat(), 5000); setInterval(() => { this.board.tidy(); changed(); }, 3000); addEventListener('pagehide', () => this.send({ x: 1 }));
  }
  dial(u, i) {
    let w; try { w = new WebSocket(u, 'mqtt'); } catch { return; } w.binaryType = 'arraybuffer'; let rest = new Uint8Array(0), ping;
    w.onopen = () => { w.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('bida' + this.id + i)])); ping = setInterval(() => w.readyState === 1 && w.send(new Uint8Array([0xc0, 0])), 25000); };
    w.onmessage = e => { const all = new Uint8Array(rest.length + e.data.byteLength); all.set(rest); all.set(new Uint8Array(e.data), rest.length);
      rest = parse(all, s => { if (s === null) { w.send(packet(0x82, [0, 1, ...str(TOPIC), 0])); this.ws[i] = w; this.ok++; this.send({ ...this.mine(), hi: 1 }); return this.changed(); } if (s.length > 500) return; let d; try { d = JSON.parse(s); } catch { return; } if (d?.id === this.id) return; this.board.put(d); if (d?.hi) setTimeout(() => this.beat(), Math.random() * 700); this.changed(); }); if (rest.length > 4096) rest = new Uint8Array(0); };
    w.onclose = () => { clearInterval(ping); if (this.ws[i] === w) { this.ws[i] = null; this.ok--; this.changed(); } setTimeout(() => this.dial(u, i), 4000 + Math.random() * 3000); };
  }
  send(d) { const m = publish(JSON.stringify({ id: this.id, ...d })); this.ws.forEach(w => { if (w?.readyState === 1) w.send(m); }); }
  beat() { this.send(this.mine() ?? { x: 1 }); } // khách đã có tên trong bàn, chủ bàn báo hộ
}
