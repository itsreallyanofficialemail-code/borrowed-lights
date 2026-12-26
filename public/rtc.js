// Borrowed Light: players joined to each other directly (WebRTC), for the stand-alone server only. server.js adds this
// file to the page; a published Claude page never loads it. Same line as in net.js, plus stats().
// The server introduces people and carries the messages of every pair that has no working direct channel right now.
// Pairs: the lower id calls. Every call has its own mark (g), so late answers to an old call are ignored.
// On a host without sockets (Cloudflare Pages) line-cf.js is there too and sets BL.link: it stands in for the socket, brings
// introductions only, and nothing carries messages for a pair that can't connect.
// Messages: n counts up (older ones are dropped, whichever way they came), h says "I hear you directly", r "through TURN".
(function (root) {
  'use strict';
  const BL = root.BL = root.BL || {};
  const BIG = 8192, SILENT = 1500, DEAD = 4000, GONE = 2500, CALL = 20000, WAITS = [1500, 4000, 10000, 30000, 60000];
  const isId = v => typeof v === 'string' && /^[0-9a-f]{12}$/.test(v), isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const isN = v => Number.isSafeInteger(v) && v >= 0;

  // Both ends and the server pass on only what these two let through, rebuilt field by field.
  function cleanSignal(s) {
    if (!isObj(s) || typeof s.g !== 'string' || !/^[0-9a-z]{1,16}$/.test(s.g)) return null;
    if (s.k === 'again') return { k: s.k, g: s.g };
    if (s.k === 'offer' || s.k === 'answer') return typeof s.sdp === 'string' && s.sdp.length <= 6000 && s.sdp.startsWith('v=0') && /^m=application /m.test(s.sdp) && !/^m=(?!application )/m.test(s.sdp) ? { k: s.k, g: s.g, sdp: s.sdp } : null;
    if (s.k === 'ice') return typeof s.c === 'string' && s.c.length <= 500 && /^(a=)?candidate:[^\r\n]+$/.test(s.c) && (s.m === null || typeof s.m === 'string' && s.m.length <= 32) && Number.isInteger(s.i) && s.i >= 0 && s.i < 8 ? { k: s.k, g: s.g, c: s.c, m: s.m, i: s.i } : null;
    return null;
  }
  function cleanIce(list) {
    const out = [], text = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n;
    for (const s of (Array.isArray(list) ? list : [list]).slice(0, 10)) {
      if (!isObj(s)) continue;
      const urls = [].concat(s.urls || s.url || []).filter(u => text(u, 300) && /^(stuns?|turns?):[^\s@]+$/i.test(u)).slice(0, 10), turn = urls.filter(u => /^turn/i.test(u)), stun = urls.filter(u => /^stun/i.test(u));
      if (stun.length) out.push({ urls: stun });
      if (turn.length && text(s.username, 1024) && text(s.credential, 1024)) out.push({ urls: turn, username: s.username, credential: s.credential });
    }
    return out;
  }

  function rtcLine(code) {
    const PC = root.RTCPeerConnection, now = () => Date.now(), peers = new Map(), link = BL.link, dead = link ? 8000 : DEAD;
    if (link && !PC) { BL.why = "This browser can't connect to other players directly. Try a current Chrome, Safari, Firefox or Edge."; return Promise.resolve(null); }
    let ws, open = false, closed = false, wait = 400, body = null, n = 0, toServer = 0, toPeers = 0, ice = [], relayOnly = false, iceCame, onpacket = () => {}, ticker = 0;
    const iceReady = new Promise(r => { iceCame = r; });
    const line = { id: null, up: false, onleave() {}, onstate() {}, peers };
    // Whoever starts listening gets everyone's latest right away, even what came before.
    Object.defineProperty(line, 'onpacket', { get: () => onpacket, set(f) { onpacket = f; queueMicrotask(() => { for (const p of [...peers.values()]) if (p.d && onpacket === f) f(p.id, p.d); }); } });

    const tell = (m, must) => { if (open && ws.readyState === 1 && ws.bufferedAmount < (must ? 500000 : 20000)) ws.send(JSON.stringify(m)); };
    const signal = (p, s) => tell({ to: p.id, s }, true);
    const caller = p => line.id < p.id;
    const direct = p => p.open && p.hears && now() - p.heard < SILENT;
    const state = () => { const up = open || peers.size > 0 && [...peers.values()].every(direct); if (up !== line.up) { line.up = up; line.onstate(up); } };

    // ---- who is here ----
    function meet(id, rtc) {
      let p = peers.get(id);
      if (!p) peers.set(id, p = { id, n: -1, d: null, lost: 0, tries: 0, retryAt: 0, offerAt: 0, startAt: 0, openAt: 0, heard: 0, via: 0, jobs: 0, chain: Promise.resolve() });
      p.rtc = !!rtc; p.lost = 0; return p;
    }
    function part(p) { hang(p); if (peers.get(p.id) !== p) return; peers.delete(p.id); line.onleave(p.id); }
    function hear(p, m) {
      if (isN(m.n)) { if (m.n <= p.n) return; p.n = m.n; }
      if (isObj(m.d)) { p.d = m.d; onpacket(p.id, m.d); }
    }

    // ---- one pair ----
    function hang(p) {
      const pc = p.pc, dc = p.dc; p.pc = p.dc = null; p.open = p.hears = p.turn = p.theirTurn = p.answered = false; p.heard = p.openAt = 0;
      if (dc) dc.onopen = dc.onclose = dc.onerror = dc.onmessage = null;
      if (pc) { pc.onicecandidate = pc.onconnectionstatechange = pc.ondatachannel = null; p.cut(); try { Promise.resolve(pc.close()).catch(() => {}); } catch (e) { /* already gone */ } }
    }
    function fail(p, say) {
      const g = p.g; if (p.openAt && now() - p.openAt > 10000) p.tries = 0;
      hang(p);
      if (caller(p)) p.retryAt = now() + WAITS[Math.min(p.tries++, WAITS.length - 1)]; else if (say) signal(p, { k: 'again', g });
    }
    function make(p, g) {
      let pc = null;
      for (const iceServers of [ice, ice.filter(s => !s.credential), []]) { try { pc = new PC({ iceServers, iceTransportPolicy: relayOnly ? 'relay' : 'all' }); break; } catch (e) { /* a browser may dislike one address: go on with fewer */ } }
      if (!pc) return null;
      p.g = g; p.startAt = now(); p.pc = pc; p.ended = new Promise(r => { p.cut = r; });
      let held = []; // our addresses wait until the call itself is on its way
      const send = c => signal(p, { k: 'ice', g, c: c.candidate, m: c.sdpMid === undefined ? null : c.sdpMid, i: c.sdpMLineIndex || 0 });
      pc.onicecandidate = e => { const c = e.candidate; if (!c || !c.candidate) return; if (held) held.push(c); else send(c); };
      p.sent = () => { const h = held; held = null; if (h) h.forEach(send); };
      pc.onconnectionstatechange = () => { if (p.pc === pc && (pc.connectionState === 'failed' || pc.connectionState === 'closed')) fail(p, true); };
      pc.ondatachannel = e => { try { e.channel.close(); } catch (x) { /* not ours */ } };
      try {
        const dc = p.dc = pc.createDataChannel('light', { ordered: false, maxRetransmits: 0, negotiated: true, id: 0 });
        dc.onopen = () => { if (p.dc !== dc) return; p.open = true; p.openAt = now(); say(p); setTimeout(() => look(p), 300); };
        dc.onclose = () => { if (p.dc === dc) fail(p, true); };
        dc.onerror = () => {};
        dc.onmessage = e => {
          if (p.dc !== dc || typeof e.data !== 'string' || e.data.length > BIG) return;
          let m; try { m = JSON.parse(e.data); } catch (x) { return; }
          if (!isObj(m)) return;
          if (m.bye === 1) { if (ws.left) ws.left(p.id); return part(p); }
          if (m.look === 1) { if (ws.look) ws.look(); return; } // someone new is waiting to be introduced
          const first = !p.heard; p.heard = now(); p.hears = m.h === 1; p.theirTurn = m.r === 1; p.away = m.z === 1;
          if (first && p.open) say(p); // so they know at once that they are heard
          hear(p, m);
        };
      } catch (e) { hang(p); return null; }
      return pc;
    }
    function say(p) {
      if (!p.open || p.dc.readyState !== 'open' || p.dc.bufferedAmount > 40000) return;
      try { p.dc.send('{"n":' + n + ',"h":' + (now() - p.heard < SILENT ? 1 : 0) + ',"r":' + (p.turn ? 1 : 0) + (link && root.document && root.document.hidden ? ',"z":1' : '') + (body ? ',"d":' + body : '') + '}'); } catch (e) { /* the next look at this pair sorts it out */ }
    }
    async function call(p) {
      p.startAt = now(); p.calling = true;
      await iceReady; p.calling = false;
      if (closed || p.pc || peers.get(p.id) !== p) return;
      const pc = make(p, Math.random().toString(36).slice(2, 12) || 'a'); if (!pc) return fail(p);
      try {
        const o = await pc.createOffer(); await pc.setLocalDescription(o);
        if (p.pc === pc) { signal(p, { k: 'offer', g: p.g, sdp: o.sdp }); p.sent(); }
      } catch (e) { if (p.pc === pc) fail(p); }
    }
    async function take(p, s) {
      if (s.k === 'offer') {
        if (caller(p) || now() - p.offerAt < 700) return;
        p.offerAt = now(); await iceReady; if (closed || peers.get(p.id) !== p) return;
        hang(p); p.g = s.g; const pc = make(p, s.g); if (!pc) return signal(p, { k: 'again', g: s.g });
        const step = f => p.pc === pc ? Promise.race([f(), p.ended]) : undefined; // a closed connection may never answer
        try {
          await step(() => pc.setRemoteDescription({ type: 'offer', sdp: s.sdp }));
          const a = await step(() => pc.createAnswer()); await step(() => pc.setLocalDescription(a));
          if (p.pc === pc) { signal(p, { k: 'answer', g: s.g, sdp: a.sdp }); p.sent(); }
        } catch (e) { if (p.pc === pc) fail(p, true); }
        return;
      }
      const pc = p.pc; if (!pc || s.g !== p.g) return;
      if (s.k === 'again') { if (caller(p)) fail(p); }
      else if (s.k === 'answer') { if (!caller(p) || p.answered) return; p.answered = true; try { await Promise.race([pc.setRemoteDescription({ type: 'answer', sdp: s.sdp }), p.ended]); } catch (e) { if (p.pc === pc) fail(p); } }
      else try { await Promise.race([pc.addIceCandidate({ candidate: s.c, sdpMid: s.m, sdpMLineIndex: s.i }), p.ended]); } catch (e) { /* one address less */ }
    }
    // Is this pair truly direct, or carried by a TURN server?
    async function look(p) {
      const pc = p.pc; if (!pc || !p.open) return;
      try {
        const all = await pc.getStats(); let pair = null;
        all.forEach(v => { if (v.type === 'transport' && v.selectedCandidatePairId) pair = all.get(v.selectedCandidatePairId) || pair; });
        if (!pair) all.forEach(v => { if (v.type === 'candidate-pair' && (v.selected || v.nominated && v.state === 'succeeded')) pair = v; });
        if (pair && p.pc === pc) p.turn = [pair.localCandidateId, pair.remoteCandidateId].some(i => { const c = all.get(i); return !!c && c.candidateType === 'relay'; });
      } catch (e) { /* only for the count */ }
    }

    function tick() {
      const t = now(); ticker++;
      for (const p of [...peers.values()]) {
        if (p.lost && t - p.lost > GONE && !direct(p)) { part(p); continue; }
        if (p.pc && !p.open && t - p.startAt > CALL) fail(p, true);
        // Silent on the direct channel while the server still brings their news: the channel is dead.
        else if (p.open && t - Math.max(p.heard, p.openAt) > dead && (link || t - p.via < 2000)) fail(p, true);
        if (open && p.rtc && caller(p) && !p.pc && !p.calling && t >= p.retryAt) call(p);
        if (ticker % 6 === 0) look(p);
      }
      if (t - toPeers > 900) { toPeers = t; for (const p of peers.values()) say(p); }
      if (t - toServer > 900) carry();
      state();
    }
    // Through the server, for those it is needed for. With nobody to carry for, it still keeps our latest for newcomers.
    function carry() { toServer = now(); if (link) return; if (body) tell({ n, d: JSON.parse(body), to: [...peers.values()].filter(p => !direct(p)).map(p => p.id) }); else tell({ ping: 1 }); }

    line.send = d => {
      const s = JSON.stringify(d); if (closed || !isObj(d) || s.length > BIG - 1000) return;
      body = s; n++; toPeers = now(); let need = false;
      for (const p of peers.values()) { say(p); if (!direct(p)) need = true; }
      if (need) carry();
    };
    const shout = s => { for (const p of peers.values()) if (p.open) try { p.dc.send(s); } catch (e) { /* the server tells them too */ } };
    line.stats = () => { const c = { direct: 0, relayed: 0, server: 0 }; for (const p of peers.values()) c[!direct(p) ? 'server' : p.turn || p.theirTurn ? 'relayed' : 'direct']++; return c; };
    line.close = () => {
      if (closed) return; closed = true; clearInterval(timer); line.up = false;
      shout('{"bye":1}'); ws.close(); setTimeout(() => { for (const p of peers.values()) hang(p); peers.clear(); }, 150);
    };

    // ---- the server ----
    let ready; const joined = new Promise(r => { ready = r; });
    function got(e) {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (!isObj(m)) return;
      if (isId(m.you)) {
        if (line.id && line.id !== m.you) for (const p of [...peers.values()]) part(p);
        line.id = m.you; line.key = m.key; open = true; wait = 400;
        const who = isObj(m.who) ? m.who : {}, all = isObj(m.all) ? m.all : {};
        for (const p of peers.values()) if (!Object.hasOwn(who, p.id) && !p.lost) p.lost = now();
        for (const id of Object.keys(who)) if (isId(id) && id !== line.id) { const w = who[id]; hear(meet(id, isObj(w) && w.r === 1), { n: isObj(w) ? w.n : undefined, d: all[id] }); }
        carry(); state(); ready(line); setTimeout(() => iceCame(), 7000); if (link) tick(); return;
      }
      if (Array.isArray(m.ice)) { ice = cleanIce(m.ice); relayOnly = m.relay === 1; return iceCame(); }
      if (isId(m.in)) { if (m.in !== line.id) { meet(m.in, m.r === 1); carry(); if (link) tick(); } return; }
      const p = peers.get(m.from || m.id); if (!p) return;
      if (m.s) { const s = cleanSignal(m.s); if (s && p.rtc && p.jobs < 80) { p.jobs++; p.chain = p.chain.then(() => take(p, s)).catch(() => {}).then(() => { p.jobs--; }); } }
      else if (m.x === 1) part(p);                      // left
      else if (m.x) { if (!p.lost) p.lost = now(); }    // lost the server; a direct channel may well live on
      else { p.via = now(); hear(p, m); }
    }
    function dial() {
      ws = link ? link(code || 'main', line, { direct, shout }) : new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?rtc=1&party=' + encodeURIComponent(code || 'main') + (line.id ? '&id=' + line.id + '&key=' + line.key : ''));
      const mine = ws;
      ws.onmessage = e => { if (mine === ws && !closed) got(e); };
      ws.onclose = e => {
        if (mine !== ws) return; open = false; if (closed) return; state();
        if (link && e.no && !line.id) return ready(null); // a clear no: BL.why says it
        if (link && e.again) wait = 100; setTimeout(() => { if (!closed) dial(); }, wait = Math.min(wait * 1.7, link ? 30000 : 5000));
      };
      ws.onerror = () => {};
    }
    // Without a server that knows everyone's latest, a newcomer first shakes hands with those who are here (10 seconds at most).
    const born = now(), met = async l => { const end = Math.min(now() + 10000, born + 13500); let some = 0; while (l && link && now() < end && [...peers.values()].some(p => !direct(p) && !p.lost)) { if (!some && [...peers.values()].some(direct)) some = now(); if (some && now() - some > 4000) break; await new Promise(r => setTimeout(r, 50)); } return l; };
    const timer = setInterval(tick, 500); dial();
    return Promise.race([joined, new Promise(r => setTimeout(r, 8000, null))]).then(met).then(l => { if (!l) line.close(); return l; });
  }
  BL.rtcLine = rtcLine;
  if (typeof module === 'object' && module.exports) module.exports = { cleanSignal, cleanIce };
})(typeof globalThis !== 'undefined' ? globalThis : this);
