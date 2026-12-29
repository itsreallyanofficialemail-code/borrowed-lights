// Borrowed Light: a party of up to 8. Every page moves its own lantern and tells the others; the longest-standing
// member keeps the clock. Shared facts only ever grow (a spark taken stays taken), so pages can merge them in any order.
(function (root) {
  'use strict';
  const BL = root.BL, MAX = 8;
  const num = (v, lo, hi, d) => typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').slice(0, n) : '';
  const r2 = v => Math.round(v * 100) / 100;
  const EMOTES = ['Over here!', 'Wait for me', 'Go, go!', 'Light, please', 'Hood up', 'Sorry!'];

  class Party {
    // on(kind, data): run (new level), join, leave, full, line, fx, done
    constructor(line, name, code, now, on) {
      this.line = line; this.name = name; this.code = code; this.now = now; this.on = on;
      this.id = line ? line.id : 'me'; this.jt = Date.now(); this.slot = 0; this.seq = 0; this.sentAt = 0;
      this.others = new Map(); this.run = { r: 0, by: '', l: -1 }; this.want = BL.USUAL.slice(); // the settings for the next level: the leader's count, and a run keeps the ones it began with
       this.game = null; this.emotes = new Map(); this.em = [0, 0];
      this.twin = false; this.active = 'me'; this.lastInput = now(); this.hidden = false; this.doneAt = 0; this.lag = [];
      this.settled = !line; this.t0 = now();
      if (line) {
        line.onpacket = (id, d) => this.hear(id, d);
        line.onleave = id => this.drop(id);
        line.onstate = (up, why) => { if (up) this.id = line.id; this.on('line', { up, why }); };
      }
    }
    close() { if (this.line) this.line.close(); this.line = null; this.others.clear(); }

    // ---- who is here ----
    members() { return [{ id: this.id, jt: this.jt, slot: this.slot, name: this.name, me: true, awake: !this.asleep() }, ...this.others.values()].sort((a, b) => a.jt - b.jt || (a.id < b.id ? -1 : 1)); }
    leader() { const m = this.members(); return m.find(p => p.awake && (p.me || this.sameRun(p))) || m[0]; }
    leading() { return !!this.leader().me; }
    asleep() { return this.others.size > 0 && (this.hidden || this.now() - this.lastInput > 60); }
    friendsAwake() { let n = 0; for (const o of this.others.values()) if (o.awake) n++; return n; }

    hear(id, d) {
      if (!d || typeof d !== 'object' || d.p !== this.code || d.v !== 1) { if (this.others.has(id)) this.drop(id); return; }
      const at = this.now();
      let o = this.others.get(id);
      if (!o) {
        o = { id, jt: num(d.jt, 0, 9e15, 9e15), buf: [], off: Infinity, jit: .03, name: '', slot: 0, first: at, was: {} };
        this.others.set(id, o); this.fresh = o;
      }
      if (d.q === o.q) return;
      o.q = d.q; o.at = at; o.name = str(d.nm, 14) || 'Friend'; o.slot = num(d.sl, 0, 7, 0) | 0; o.awake = d.a === 1; o.d = d;
      const s = num(d.s, 0, 9e9, 0) / 1000, lag = at - s;
      if (s < (o.s || 0) - 1) { o.buf = []; o.off = Infinity; }
      o.s = s;
      o.off = Math.min(o.off + .0004, lag); o.jit = Math.max(o.jit * .985, Math.min(.25, lag - o.off));
      if (o.fresh !== false) { o.fresh = false; if (this.settled) this.on('join', o); }
      const run = d.r && { r: num(d.r[0], 0, 1e6, 0) | 0, by: str(d.r[1], 64), l: num(d.r[2], -1, BL.LEVELS.length - 1, -1) | 0, cf: BL.setting(d.rc) || BL.USUAL };
      if (run) { o.run = run; if (run.r > this.run.r || run.r === this.run.r && run.by > this.run.by) this.adopt(run, num(d.c, 0, 1e8, 0) / 1000); }
      if (d.cf && this.leader() === o) this.want = BL.setting(d.cf) || this.want;
      if (!this.sameRun(o)) { o.buf = []; return; }
      o.buf.push({ s, x: num(d.x, -5, 500, 0), y: num(d.y, -20, 60, 0), vx: num(d.vx, -9, 9, 0), vy: num(d.vy, -20, 20, 0), mo: this.game && Array.isArray(d.mo) ? this.beastly(d.mo) : null });
      if (o.buf.length > 14) o.buf.shift();
      if (this.game) this.facts(o, d);
    }
    drop(id) { const o = this.others.get(id); if (!o) return; this.others.delete(id); if (this.game) this.game.remove(id); this.emotes.delete(id); this.on('leave', o); }
    sameRun(o) { return !!o.run && o.run.r === this.run.r && o.run.by === this.run.by; }

    // Monsters as the leader tells them, checked: number -> place, state, facing, time.
    beastly(a) {
      const M = this.game.mon, o = {};
      for (let k = 0; k + 3 < a.length && k < 160; k += 4) { const i = num(a[k], -1, 999, -1) | 0, s = num(a[k + 2], 0, BL.STATES.length * 2 - 1, 2) | 0; if (M[i]) o[i] = { q: num(a[k + 1], -1e5, 1e5, 0) / 100, st: BL.STATES[s >> 1], face: s & 1 ? 1 : -1, t: num(a[k + 3], 0, 1000, 0) / 50 }; }
      return o;
    }
    facts(o, d) {
      const g = this.game, sp = num(d.sp, 0, 7, 0) | 0, at = { id: o.id, x: num(d.x, -5, 500, 0), y: num(d.y, -20, 60, 0) };
      if (sp & ~g.sp) { g.sp |= sp; g.say('spark', at); }
      if (d.lt === 1 && !g.latch) { g.latch = true; g.say('latch', at); }
      const ck = num(d.ck, -1, g.L.checks.length - 1, -1) | 0;
      if (ck > g.ck) { g.ck = ck; const c = g.L.checks[ck]; g.say('check', { id: 0, x: c.x, y: c.y }); }
      const B = g.L.boss; // its wounds only ever add up; fires from before the last one are out
      if (B && Array.isArray(d.bh)) { const n = num(d.bh[0], 0, B.hp, 0) | 0; if (n > g.hits) g.wound(n, Math.min(g.t + 2, num(d.bh[1], 0, 1e8, 0) / 1000)); }
      if (Array.isArray(d.br)) d.br.slice(0, 40).forEach((v, i) => { v = num(v, -1, 1e8, -1) / 1000; if (v >= 0 && g.L.braziers[i] && v < g.t + 2 && !(B && B.fires.includes(i) && v < g.hitT + BL.SMOKE - .1) && !(g.br[i] >= v)) { if (!(g.t - g.br[i] < BL.BURN)) g.say('brazier', { id: o.id, x: g.L.braziers[i].x, y: g.L.braziers[i].y }); g.br[i] = v; } });
      if (Array.isArray(d.em) && d.em[1] !== o.emq) { const first = o.emq === undefined; o.emq = d.em[1]; if (EMOTES[d.em[0]] && d.em[1] && !first) this.emotes.set(o.id, { text: EMOTES[d.em[0]], until: this.now() + 2.6 }); }
      if (d.D === 1 && this.leader().id === o.id && !g.done) { g.done = true; g.say('win', at); }
    }

    // ---- levels ----
    start(l) { this.adopt({ r: this.run.r + 1, by: this.id, l, cf: this.watch ? BL.USUAL : this.want.slice() }, 0); this.sentAt = 0; this.send(); }
    adopt(run, t) {
      this.run = run; this.doneAt = 0; this.lag = []; this.active = 'me'; this.twin = false; BL.tune(run.cf);
      if (run.l < 0) { this.game = null; this.on('run', run); return; }
      const def = BL.LEVELS[run.l], g = this.game = new BL.Game(BL.build(def));
      g.world = def.world; g.t = t; g.index = run.l; g.falls = 0;
      this.me = g.add('me', this.slot % 2, { slot: this.slot, name: this.name, awake: true });
      for (const o of this.others.values()) { o.buf = []; o.was = {}; }
      this.on('run', run);
    }

    // Lanterns: even slots are suns, odd are moons. Whoever came later gives way.
    slots() {
      const all = this.members(), mine = all.findIndex(m => m.me), before = all.slice(0, mine), rest = all.filter(m => !m.me);
      const taken = new Set(rest.map(m => m.slot)), free = [0, 1, 2, 3, 4, 5, 6, 7].filter(s => !taken.has(s));
      if (mine >= MAX) { this.on('full'); return; }
      const count = (list, t) => list.filter(m => m.slot % 2 === t).length;
      const pick = t => { const f = free.filter(s => s % 2 === t); return f.length ? f[0] : free[0]; };
      const clash = before.some(m => m.slot === this.slot);
      if (clash || !this.settled) { this.slot = pick(count(rest, 0) <= count(rest, 1) ? 0 : 1) ?? 0; }
      else {
        const up = all.filter(m => m.awake), mt = this.slot % 2;
        if (up.length > 1 && count(up, mt) - count(up, 1 - mt) >= 2) {
          const last = up.filter(m => m.slot % 2 === mt).pop();
          if (last && last.me) this.slot = pick(1 - mt) ?? this.slot;
        }
      }
      if (this.me) { this.me.slot = this.slot; this.me.team = this.slot % 2; }
    }

    // ---- every frame ----
    touch() { this.lastInput = this.now(); }
    emote(i) { this.em = [i, this.em[1] + 1]; this.emotes.set('me', { text: EMOTES[i], until: this.now() + 2.6 }); this.sentAt = 0; }
    swap() { if (this.twin && this.game) { this.active = this.active === 'me' ? 'twin' : 'me'; return true; } return false; }

    // Before the rules run: put friends where they are now, keep the clock, mind the second lantern.
    before(dt) {
      const now = this.now(), g = this.game;
      if (!this.settled && now - this.t0 > 1.6) { this.slots(); this.settled = true; this.on('settled'); }
      if (this.settled && now - (this.slotAt || 0) > .5) { this.slotAt = now; this.slots(); }
      for (const o of this.others.values()) if (now - o.at > 6) { o.awake = false; if (now - o.at > 45) this.drop(o.id); }
      if (!g) return;
      // The second lantern is there exactly while nobody else is.
      const alone = this.friendsAwake() === 0;
      if (alone && !this.twin && this.settled) {
        const t = 1 - this.slot % 2, used = new Set(this.members().map(m => m.slot)); let s = t; while (used.has(s) && s < 6) s += 2;
        g.add('twin', t, { slot: s, name: 'Second hero', awake: true }); this.twin = true; this.on('twin', true);
      } else if (!alone && this.twin) {
        const tw = g.get('twin');
        if (tw && this.active === 'twin' && !(tw.dead > 0)) { for (const k of ['x', 'y', 'px', 'py', 'vx', 'vy']) this.me[k] = tw[k]; this.me.ride = null; }
        g.remove('twin'); this.twin = false; this.active = 'me'; this.on('twin', false);
      }
      if (this.twin) { const tw = g.get('twin'); if (tw) tw.team = 1 - this.me.team; }
      this.me.awake = !this.asleep();
      this.clock(now, dt);
      const list = [];
      for (const o of this.others.values()) {
        let p = g.get(o.id);
        if (!this.sameRun(o) || !o.buf.length) { if (p) g.remove(o.id); continue; }
        if (!p) { p = g.add(o.id, o.slot % 2, { local: false }); p.x = p.px = o.buf[o.buf.length - 1].x; p.y = p.py = o.buf[o.buf.length - 1].y; }
        list.push([o, p]);
      }
      for (const [o, p] of list) this.place(o, p, now);
      // The leader's page moves the monsters. If it goes quiet, each page carries on from what it last saw.
      if (g.mon.length) { const l = this.leader(), b = !l.me && this.sameRun(l) && now - l.at < .7 && l.buf; g.follow = !!(b && b.length && b[b.length - 1].mo); if (g.follow) this.beasts(l, now); }
      // A friend riding on someone is drawn on that someone, not where the wire says.
      list.sort((a, b) => b[1].y - a[1].y);
      for (const [o, p] of list) if (typeof o.d.on === 'string') {
        const c = g.get(o.d.on === this.id ? 'me' : o.d.on);
        if (!c || c === p) continue;
        p.ride = c.id; // what they say, so two people never end up standing on each other
        if (!(c.dead > 0) && !g.rides(c, p) && Math.abs(c.x - p.x) < 5 && Math.abs(c.y - BL.H - p.y) < 10) { p.x = c.x + num(o.d.ox, -.6, .6, 0); p.y = c.y - BL.H; }
      }
    }
    // Show the leader's monsters where they were at the moment its lantern is shown at.
    beasts(o, now) {
      const g = this.game, b = o.buf, want = now - o.off - Math.min(.3, .055 + o.jit); let i = b.length - 1; while (i > 0 && (b[i].s > want || !b[i].mo)) i--;
      const a = b[i], c = b[i + 1] && b[i + 1].mo ? b[i + 1] : null; if (!a.mo) return;
      const k = c ? Math.min(1, Math.max(0, (want - a.s) / Math.max(.001, c.s - a.s))) : 0, e = Math.min(.15, Math.max(0, want - a.s));
      for (const m of g.mon) {
        const A = a.mo[m.i], C = c && c.mo[m.i]; if (!A && !C) { if (m.t > 0 && m.t < 99) g.rest(m); continue; }
        const late = C && (!A || want >= c.s - C.t && (C.st !== A.st || C.t < A.t)), s = late ? C : A; let q = s.q, t = late ? C.t - (c.s - want) : C ? A.t + (C.t - A.t) * k : A.t + e; // already in its next state?
        if (A && C) { let d = C.q - A.q; if (m.k === 'climb') d -= Math.round(d); if (Math.abs(d) < 1.5) q = A.q + d * k; }
        g.setMon(m.i, q, s.st, s.face, Math.max(0, t));
      }
    }
    place(o, p, now) {
      const d = o.d, b = o.buf, want = now - o.off - Math.min(.3, .055 + o.jit);
      let i = b.length - 1; while (i > 0 && b[i].s > want) i--;
      const a = b[i], c = b[i + 1]; let x, y;
      if (c && want >= a.s) { const k = (want - a.s) / Math.max(.001, c.s - a.s); x = a.x + (c.x - a.x) * k; y = a.y + (c.y - a.y) * k; if (Math.abs(c.x - a.x) + Math.abs(c.y - a.y) > 3) { x = c.x; y = c.y; } }
      else if (want < a.s) { x = a.x; y = a.y; }
      else { const e = Math.min(.12, want - a.s); x = a.x + a.vx * e; y = d.g ? a.y : a.y + a.vy * e; }
      p.x = x; p.y = y; p.vx = a.vx; p.vy = a.vy; p.face = d.f === -1 ? -1 : 1; p.ground = d.g === 1; p.ride = null;
      p.team = o.slot % 2; p.slot = o.slot; p.name = o.name; p.awake = !!o.awake; p.ci = num(d.ci, -1, 60, -1) | 0; p.deaths = num(d.n, 0, 9999, 0) | 0;
      const w = o.was, dead = num(d.d, 0, 2, 0), hood = d.h === 1, fl = d.l > 0, g = this.game;
      if (dead > 0 && !(w.dead > 0)) { g.say(d.w === 'back' ? 'back' : 'die', p, { why: str(d.w, 6) }); if (d.w !== 'back' && w.seen) g.together(p); }
      if (!dead && w.dead > 0) g.say('spawn', p);
      if (hood !== !!w.hood && w.seen) g.say(hood ? 'hood' : 'unhood', p);
      if (fl && !w.fl) g.say('flare', p);
      if (p.vy < -9 && !(w.vy < -9)) g.say(p.vy < -14 ? 'bounce' : 'jump', p);
      p.dead = dead; p.hood = hood; p.flare = num(d.l, 0, 3, 0);
      o.was = { dead, hood, fl, vy: p.vy, seen: true };
    }
    clock(now, dt) {
      const l = this.leader(); if (l.me || !this.sameRun(l) || l.at === undefined) { this.lag = []; return; }
      if (l.q !== this.clockQ) { this.clockQ = l.q; this.lag.push([l.at, num(l.d.c, 0, 1e8, 0) / 1000 - l.at]); if (this.lag.length > 40) this.lag.shift(); }
      if (!this.lag.length) return;
      const diff = Math.max(...this.lag.map(v => v[1])) + now + .04 - this.game.t;
      this.game.t += Math.abs(diff) > .5 ? diff : diff * Math.min(1, dt * 2);
    }

    // After the rules ran: tell the others, and move on when the level is done.
    after() {
      const g = this.game, now = this.now();
      if (g && g.done && !this.doneAt) { this.doneAt = now; this.on('done', g); }
      if (g && this.doneAt && now - this.doneAt > (this.watch ? 3 : 5.5) && this.leading() && !this.hold) this.start(this.run.l + 1 < BL.LEVELS.length ? this.run.l + 1 : -1);
      const m = this.me, still = !g || !m || (Math.abs(m.vx) < .05 && m.ground && !(m.dead > 0) && !(m.flare > 0) && m.x === this.sx && m.y === this.sy && m.hood === this.sh && !(g.mon.some(q => q.st !== 'idle' && (q.on || q.st !== 'walk' && q.st !== 'rise') && q.st !== 'cower' && q.st !== 'dead') && this.leading()));
      if (now - this.sentAt >= (still ? .22 : .049)) this.send();
    }
    send() {
      if (!this.line || !this.id) return;
      const now = this.now(), g = this.game, m = this.me;
      this.sentAt = now;
      const d = { v: 1, p: this.code, q: ++this.seq, jt: this.jt, nm: this.name, sl: this.slot, s: Math.round(now * 1000), a: this.asleep() ? 0 : 1, r: [this.run.r, this.run.by, this.run.l], rc: this.run.cf || BL.USUAL, cf: this.want };
      if (g && m) {
        this.sx = m.x; this.sy = m.y; this.sh = m.hood;
        Object.assign(d, { c: Math.round(g.t * 1000), x: r2(m.x), y: r2(m.y), vx: r2(m.vx), vy: r2(m.vy), f: m.face, g: m.ground ? 1 : 0, h: m.hood ? 1 : 0, l: r2(m.flare), d: m.dead > 0 ? r2(m.dead) : 0, w: m.why || '', ci: m.ci, n: m.deaths, sp: g.sp, lt: g.latch ? 1 : 0, ck: g.ck, em: this.em, D: g.done ? 1 : 0 });
        if (g.L.braziers.length) d.br = g.L.braziers.map((_, i) => g.br[i] === undefined ? -1 : Math.round(g.br[i] * 1000));
        if (g.mon.length && this.leading()) d.mo = g.packMon();
        if (g.L.boss) d.bh = [g.hits, Math.max(0, Math.round(g.hitT * 1000))];
        if (typeof m.ride === 'string') { const c = g.get(m.ride); if (c) { d.on = m.ride; d.ox = r2(m.x - c.x); } }
      }
      this.line.send(d);
    }
  }
  BL.Party = Party; BL.EMOTES = EMOTES;
})(typeof globalThis !== 'undefined' ? globalThis : this);
