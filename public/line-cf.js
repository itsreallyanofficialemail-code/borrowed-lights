// Borrowed Light: the introductions on Cloudflare Pages, where there are no sockets. rtc.js uses this in place of a
// WebSocket. It asks cloudflare/_worker.js now and then who is here and what the others want to tell us: often while two
// players are being introduced, rarely once everyone is connected. Only the page packed for Cloudflare loads this file.
// Trouble worth telling goes to BL.note(text) if the page has it, else to a small box of its own.
(function (root) {
  'use strict';
  const BL = root.BL = root.BL || {}, now = () => Date.now(), doc = root.document;
  const AWAY = "The game's host can't be reached. Check your internet connection, then try again.";
  const ODD = "The game's host didn't answer as it should. If many people played today, its free daily allowance may be used up. It fills up again at midnight UTC.";
  function note(text) {
    if (typeof BL.note === 'function') return BL.note(text);
    if (!doc || !doc.body) return;
    const d = doc.createElement('div'); d.setAttribute('role', 'status'); d.textContent = text;
    d.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99;max-width:min(92vw,480px);background:#fff4dc;color:#1d2430;border-radius:14px;padding:12px 16px;font:600 15px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px #0007';
    doc.body.append(d); d.addEventListener('click', () => d.remove()); setTimeout(() => d.remove(), 12000);
  }
  async function ask(path, o, ms) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 8000); let r, j;
    try { r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o), signal: c.signal }); } catch (e) { clearTimeout(t); throw { say: AWAY }; }
    try { j = await r.json(); } catch (e) { /* a page instead of an answer */ } finally { clearTimeout(t); }
    if (!j || typeof j !== 'object') throw { say: ODD };
    if (!r.ok) throw { say: typeof j.say === 'string' ? j.say : ODD, no: ['full', 'nodb'].includes(j.error) };
    return j;
  }

  // ---- the party in the web address ----
  // borrowed-lights.pages.dev/friday+team is the party "friday team". Names that are something else on this host, or that
  // an address can't carry safely, go as /?party=... instead. Pages answers every such address with the game itself.
  const TAKEN = /^(health|api|art|fonts|index|404|cdn-cgi|_.*)$/, whole = s => { try { return encodeURIComponent(s); } catch (e) { return ''; } };
  const tidy = s => String(s).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 24).replace(/[\ud800-\udbff]$/, '').trim().toLowerCase(), enc = s => whole(s).replace(/%20/g, '+').replace(/[!'()*.]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const plainly = c => !TAKEN.test(c) && !/[\/\\.%?#+]/.test(c), dec = s => { try { return tidy(decodeURIComponent(s.replace(/\+/g, ' '))); } catch (e) { return ''; } };
  BL.place = {
    // The party this address names, or ''.
    read(at) { const q = /[?&]party=([^&]*)/.exec(at.search || ''), p = /^\/([^/]+)\/?$/.exec(at.pathname || ''); if (q) return dec(q[1]); const c = p ? dec(p[1]) : ''; return plainly(c) ? c : ''; },
    path(code) { const c = tidy(code || ''); return !c || !enc(c) ? '/' : (plainly(c) ? '/' : '/?party=') + enc(c); },
    party() { return root.location ? this.read(root.location) : ''; },
    link(code) { return root.location.origin + this.path(code); },
    show(code) { const c = tidy(code); return root.location.host + (plainly(c) ? '/' : '/?party=') + c.replace(/ /g, '+'); }, // the same, easier to read
    set(code) { try { root.history.replaceState(null, '', this.path(code)); } catch (e) { /* the address stays as it is */ } }
  };

  let told = 0; // when we last said that someone can't be reached
  BL.link = (code, line, near) => {
    const since = new Map(), left = new Map(); if (!line.id) BL.why = AWAY;
    let id, key, got = 0, o = 0, out = [], sent = null, asking = false, last = 0, fails = 0, seated = false, over = false, poked = false, tries = 0, askedAt = 0, news = now();
    const s = { readyState: 0, bufferedAmount: 0, onmessage() {}, onclose() {} };
    const give = m => { if (!over) s.onmessage({ data: JSON.stringify(m) }); };
    const end = e => { if (over) return; stop(); s.onclose(e || {}); };
    const stop = () => { over = true; s.readyState = 3; clearInterval(timer); if (root.removeEventListener) root.removeEventListener('pagehide', gone); };
    const bye = () => {
      if (!seated) return; seated = false; const b = JSON.stringify({ op: 'leave', party: code, id, key });
      try { if (root.navigator && navigator.sendBeacon && navigator.sendBeacon('/api/party', new Blob([b], { type: 'application/json' }))) return; } catch (e) { /* the other way */ }
      fetch('/api/party', { method: 'POST', headers: { 'content-type': 'application/json' }, body: b, keepalive: true }).catch(() => {});
    };
    const gone = () => { near.shout('{"bye":1}'); bye(); setTimeout(() => end({ again: 1 }), 1000); }; // the last line only happens if the page comes back

    s.send = t => { const m = JSON.parse(t); if (m.to && m.s) out.push([m.to, m.s]); };
    s.close = () => { if (over) return; stop(); bye(); };
    s.left = who => { left.set(who, now()); };
    s.look = () => { if (now() - last > 1000) poked = true; };

    // How long until we ask again, in ms. This keeps a long evening with 8 friends far below the free daily allowance.
    function pace() {
      const t = now(), hidden = !!(doc && doc.hidden); let ms = Infinity, apart = 0, first = true;
      for (const p of line.peers.values()) {
        if (near.direct(p)) { since.delete(p.id); p.knew = true; if (p.id < line.id && !p.away) first = false; continue; }
        if (!since.has(p.id)) since.set(p.id, t);
        const d = t - since.get(p.id), calling = p.pc && !p.open;
        ms = Math.min(ms, d < 8000 ? 400 : d < 20000 || calling && d < 90000 ? 700 : d < 180000 || calling ? 3000 : 10000);
        if (!p.lost && d > (p.knew ? 45000 : 25000)) apart++;
      }
      for (const k of since.keys()) if (!line.peers.has(k)) since.delete(k);
      if (apart && t - told > 120000) {
        told = t; note((apart === 1 ? "You and one friend can't reach each other" : "You can't reach " + apart + ' of your friends') + '. Most likely one of your networks is blocking it. You may not see each other in the game. Try another network, for example a phone hotspot instead of school or office Wi-Fi.' + (line.relay ? '' : ' (The relay that helps with this isn\'t working right now.)'));
      }
      // Everyone is connected: one of us keeps an eye on the door and wakes the others when someone new comes.
      const calm = t - news;
      if (ms === Infinity) ms = !first ? 15000 : line.peers.size >= 7 ? 6000 : calm < 600000 ? 2000 : calm < 1800000 ? 4000 : 10000;
      return hidden && ms > 700 ? Math.max(ms, 15000) : ms;
    }

    async function look() {
      asking = true; last = now(); const wasPoked = poked; poked = false;
      if (!sent && out.length) { sent = out.splice(0, 200); o++; }
      try {
        const r = await ask('/api/party', { op: 'look', party: code, id, key, got, next: pace(), o, out: sent || undefined });
        if (over) return; if (r.again) return end({ again: 1 });
        sent = null; fails = 0; const who = new Set(r.who), t = now(); let fresh = false;
        for (const k of who) if (!(left.get(k) > t - 10000)) { const p = line.peers.get(k); if (!p || p.lost) { if (!p) fresh = true; give({ in: k, r: 1 }); } }
        for (const p of line.peers.values()) if (!who.has(p.id) && !p.lost) give({ id: p.id, x: 2 });
        if (fresh) { news = t; if (!wasPoked) near.shout('{"look":1}'); relays(); }
        got = r.n; const by = new Map(); for (const [from, list] of r.mail) by.set(from, [...by.get(from) || [], ...list]);
        for (const [from, list] of by) { let i = list.length - 1; while (i > 0 && list[i].k !== 'offer') i--; for (const x of list.slice(Math.max(i, 0))) give({ from, s: x }); } // of several calls only the last one counts
      } catch (e) { if (!over && ++fails >= 3) end({}); } finally { asking = false; }
    }
    // The relay details stay good for the whole evening; asked again only when someone new comes after half an hour.
    async function relays() {
      if (now() - askedAt < 24000 || line.relay && now() - line.relayAt < 1800000) return; askedAt = now();
      try { const r = await ask('/api/ice', { party: code, id, key }, 6000); if (r.turn === true || !line.relay) give({ ice: r.iceServers }); if (r.turn === true) { line.relay = true; line.relayAt = now(); return; } }
      catch (e) { if (!line.relay) give({ ice: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] }); }
      if (++tries < 4) setTimeout(() => { if (!over) relays(); }, 25000);
    }
    (async () => {
      try {
        const r = await ask('/api/party', { op: 'join', party: code, id: line.id || undefined, key: line.key });
        id = r.you; key = r.key; seated = true; if (over) return bye();
        s.readyState = 1; BL.why = ''; last = now(); const who = {}; for (const k of r.who) who[k] = { r: 1 };
        give({ you: id, key, who }); relays();
      } catch (e) { if (over) return; BL.why = e.say || AWAY; end({ no: !!e.no }); }
    })();
    const timer = setInterval(() => {
      if (!seated || asking) return; const t = now() - last, wait = pace() * (1 + fails);
      if (t >= wait || t >= 350 && (out.length && !sent || poked)) look();
    }, 100);
    if (root.addEventListener) root.addEventListener('pagehide', gone);
    return s;
  };
  if (typeof module === 'object' && module.exports) module.exports = {};
})(typeof globalThis !== 'undefined' ? globalThis : this);
