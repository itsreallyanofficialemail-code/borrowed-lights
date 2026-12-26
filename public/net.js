// Borrowed Light: the wire. Each open page keeps ONE small message current ("here is where I am and what I know"),
// and everyone sees everyone's latest. Nothing else is ever sent, so a lost message mends itself.
// A line has: id, up, onpacket(id, data), onleave(id), onstate(up, why), send(data), close().
(function (root) {
  'use strict';
  const BL = root.BL;

  // The room of a published Claude page: whoever has the page open now.
  async function claudeLine() {
    const room = root.claude && root.claude.use ? await root.claude.use('room') : null;
    if (!room) return null;
    const line = { id: null, up: false, onpacket() {}, onleave() {}, onstate() {} };
    const dead = e => { line.up = false; line.dead = true; line.onstate(false, e && e.code); };
    const known = new Set();
    const offs = [
      room.onPeers(ch => {
        for (const p of ch.peers) if (p.sameTab) line.id = p.peer;
        for (const p of ch.left) if (!p.sameTab) { known.delete(p.peer); line.onleave(p.peer); }
        for (const p of [...ch.joined, ...ch.updated]) if (!p.sameTab && p.kind === 'viewer' && p.presence && p.presence.g) { known.add(p.peer); line.onpacket(p.peer, p.presence.g); }
      }, dead),
      room.onConnection(up => { line.up = up; line.onstate(up); }, dead)
    ];
    line.send = g => { if (!line.dead) room.presence({ g }).catch(() => {}); };
    line.close = () => { offs.forEach(f => f()); if (!line.dead) room.presence({ g: null }).catch(() => {}); };
    // Our own label arrives a moment after the first delivery.
    for (let i = 0; i < 80 && !line.id && !line.dead; i++) await new Promise(r => setTimeout(r, 100));
    return line.id ? line : (line.close(), null);
  }

  // The little server in server.js, for playing without Claude.
  function serverLine(code) {
    return new Promise(res => {
      const line = { id: null, up: false, onpacket() {}, onleave() {}, onstate() {} }, here = new Set();
      let ws, closed = false, wait = 400, last = null;
      const open = () => {
        ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?party=' + encodeURIComponent(code || 'main') + (line.id ? '&id=' + line.id + '&key=' + line.key : ''));
        ws.onmessage = e => {
          let m; try { m = JSON.parse(e.data); } catch (_) { return; }
          if (m.you) { line.id = m.you; line.key = m.key; line.up = true; wait = 400; for (const id of here) if (!(id in m.all)) { here.delete(id); line.onleave(id); } for (const id in m.all) { here.add(id); line.onpacket(id, m.all[id]); } line.onstate(true); if (last) line.send(last); res(line); }
          else if (m.x) { here.delete(m.id); line.onleave(m.id); }
          else if (m.id) { here.add(m.id); line.onpacket(m.id, m.d); }
        };
        ws.onclose = () => { if (line.up) { line.up = false; line.onstate(false); } if (!closed) setTimeout(open, wait = Math.min(wait * 1.7, 5000)); };
        ws.onerror = () => {};
      };
      line.send = d => { last = d; if (ws.readyState === 1 && ws.bufferedAmount < 20000) ws.send(JSON.stringify({ d })); };
      line.close = () => { closed = true; ws.close(); };
      open(); setTimeout(() => res(line.id ? line : null), 8000);
    });
  }
  // rtc.js is only there when server.js or Cloudflare serves the page (line-cf.js: Cloudflare only, it sets BL.link).
  // The party name matters only there. After a null, BL.why may hold the reason in plain words.
  BL.connect = code => { BL.why = ''; return !root.BL_SERVER ? claudeLine() : BL.rtcLine && (BL.link || root.RTCPeerConnection) ? BL.rtcLine(code) : serverLine(code); };
})(typeof globalThis !== 'undefined' ? globalThis : this);
