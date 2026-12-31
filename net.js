// Phòng chơi qua WebRTC: mọi người nối thẳng tới máy chủ phòng, chủ phòng chuyển tin. PeerJS chỉ giúp hai máy tìm thấy nhau.
const PRE = 'bida-devqn-', rid = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => 'abcdefghijklmnopqrstuvwxyz012345'[b % 32]).join('');
const token = (() => { try { return sessionStorage.bidaTok ||= rid(12); } catch { return rid(12); } })();
export class Net {
  constructor(on) { this.on = on; this.host = false; this.me = -1; this.list = []; this.up = null; this.link = ''; this.cap = 4; this.peer = null; }
  names() { return this.list.slice(0, 4).map(p => p.name); }
  online(i) { return i === 0 || !!this.list[i]?.conn?.open; }
  live() { return this.host ? this.list.some(p => p.conn?.open) : !!this.up?.open; }
  send(d, skip) { if (this.host) this.list.forEach(p => { if (p.conn?.open && p !== skip) p.conn.send(d); }); else if (this.up?.open) this.up.send(d); }
  tell() { this.on.lobby(this.names()); this.list.forEach((p, i) => { if (p.conn?.open) p.conn.send({ t: 'lobby', names: this.names(), me: i }); }); }
  swap() { this.list.push(...this.list.splice(1, 1)); this.tell(); }
  purge() { this.list = this.list.filter((p, i) => !i || p.conn?.open); this.tell(); }
  leave() { const p = this.peer; if (!p) return; this.send({ t: 'bye' }); this.peer = null; clearInterval(this.timer); setTimeout(() => p.destroy(), 300); this.host = this.full = false; this.me = -1; this.list = []; this.up = null; this.link = ''; }
  err(e) { this.on.status(e.type === 'peer-unavailable' ? 'Không thấy phòng. Nhờ chủ phòng mở lại hoặc gửi link mới.' : 'Mạng đang trục trặc, đang thử lại…'); }
  create(name, { code = rid(8), cap = 4, taken } = {}) {
    this.cap = cap; this.host = true; this.me = 0; this.list = [{ name }]; this.link = `${location.origin}${location.pathname}?phong=${code}`; this.tell();
    const p = this.peer = new window.Peer(PRE + code); p.on('disconnected', () => setTimeout(() => p.destroyed || p.reconnect(), 2000)); p.on('error', e => { if (this.peer !== p) return; if (e.type === 'unavailable-id' && taken) { this.peer = null; this.host = false; p.destroy(); return taken(); } this.err(e); }); p.on('open', () => this.peer === p && this.on.hosted());
    p.on('connection', c => {
      const tok = String(c.metadata?.tok ?? ''), nm = String(c.metadata?.name ?? 'Khách').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Khách'; let who = null;
      c.on('open', () => {
        who = this.list.find(x => x.tok && x.tok === tok); if (!who) { if (this.list.length >= cap) { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); return; } who = { tok }; this.list.push(who); }
        const old = who.conn; who.conn = c; who.name = nm; if (old && old !== c) old.close(); this.tell(); this.on.joined(c);
      });
      c.on('data', d => { if (this.peer !== p || !who || who.conn !== c || !d || typeof d !== 'object') return; if (d.t === 'bye') { who.bye = true; return c.close(); } const i = this.list.indexOf(who); if (d.t === 'emo') d = { t: 'emo', i: d.i, seat: i }; if (this.on.data(d, i)) this.send(d, who); });
      const gone = () => { if (this.peer !== p || !who || who.conn !== c) return; who.conn = null; const bye = who.bye; who.bye = false; this.on.status(bye ? `${who.name} đã rời bàn.` : `${who.name} mất kết nối, đang chờ vào lại.`); this.on.left(bye); }; c.on('close', gone); c.on('error', gone);
    });
  }
  join(code, name) {
    this.on.status('Đang vào phòng…'); const p = this.peer = new window.Peer(); let since = Date.now(), ever = false;
    const dial = () => { if (this.peer !== p || p.destroyed || this.full) return; if (this.up?.open) { since = Date.now(); return; } if (Date.now() - since > (ever ? 20000 : 9000)) return this.on.lost(undefined, ever ? false : 'im'); const c = this.up = p.connect(PRE + code, { reliable: true, metadata: { name, tok: token } });
      c.on('open', () => ever = true); c.on('data', d => { if (this.peer !== p || !d || typeof d !== 'object') return; if (d.t === 'full') { this.full = true; this.on.status('Bàn đã đủ người.'); return this.on.lost('Bàn vừa đủ người, chọn bàn khác nhé.'); } if (d.t === 'bye') return this.on.lost('Chủ bàn đã rời.'); if (d.t === 'lobby') { if (!Array.isArray(d.names)) return; this.me = d.me | 0; return this.on.lobby(d.names.slice(0, 4)); } this.on.data(d, 0); });
      c.on('close', () => { if (this.peer === p && !this.full) this.on.status('Mất kết nối với phòng, đang vào lại…'); }); };
    p.on('open', () => { dial(); clearInterval(this.timer); this.timer = setInterval(dial, 5000); }); p.on('disconnected', () => setTimeout(() => p.destroyed || p.reconnect(), 2000)); p.on('error', e => { if (this.peer !== p) return; this.err(e); if (e.type === 'peer-unavailable' && !ever) this.on.lost('Bàn này vừa dọn, chọn lại nhé.', true); });
  }
}
