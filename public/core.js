// Borrowed Light: the rules of the world. No drawing, no network, no DOM, so it also runs in Node.
// Units are tiles. y grows downward; a player's (x, y) is the middle of their feet.
(function (root) {
  'use strict';
  const W = 0.62, H = 0.88, RUN = 6.2, GRAV = 34, JUMP = 12.65, BOUNCE = 17.8, VMAX = 16;
  let R = 3.1, FLARE_R = 6.4, GRACE = 0.3, SHY = 0, CR = 3;
  const FLARE_T = 2.6, BURN = 8, BURN_R = 4.3;
  const DT = 1 / 60;
  let FLARE_CD = 5, PACE = 1, POSTS = true, FATE = false; // these can be set, see tune()
  const PLATES = 'abcd', DOORS = 'ABCD';
  const LINK = 9.1, SMOKE = 4, CRUMBLE = .7, MEND = 3, OUT = 1.1, IN = 1.5, WARN = .35;
  // Monsters. Half width and height of the body; then how each kind behaves (tiles, tiles/s, seconds).
  const BODY = { crawl: [.55, .5], walk: [.3, 1], climb: [.3, 1], boss: [.8, 2.6] };
  const AI = { crawl: { go: 1.5, run: 3.8, see: 5, at: 2.3, wind: .45, v: 9, leap: .28, back: .6 }, walk: { go: 1.1, run: 3.2, see: 5, at: 2.4, wind: .55, v: 8, leap: .32, back: .8 },
    climb: { see: 3.6, at: 2.5, wind: .5, leap: .5, back: .65, arm: 1.7 }, boss: { run: 1.9, at: 4.5, wind: .65, back: 1 } };
  const STATES = ['walk', 'idle', 'spot', 'chase', 'wind', 'lunge', 'back', 'cower', 'hit', 'dead', 'rise', 'cast', 'slam'], SOFT = { spot: 1, cower: 1, hit: 1, dead: 1, rise: 1 }, LOUD = { spot: 1, wind: 1, lunge: 1, slam: 1, cast: 1, rise: 1, hit: 1, dead: 1 };
  const WAKE = 8.5, WAVE_V = 6.5, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---- level parsing: rooms are ASCII maps, joined left to right, bottoms aligned ----
  function build(def) {
    const rooms = def.rooms.map(r => {
      const rows = r.m.replace(/^\n+|\s+$/g, '').split('\n');
      const w = Math.max(...rows.map(s => s.length));
      return { rows: rows.map(s => s.padEnd(w, '.')), w, h: rows.length, r };
    });
    const h = Math.max(...rooms.map(r => r.h)), grid = Array.from({ length: h }, () => '');
    const L = { name: def.name, h, w: 0, grid, starts: [], spawn: { x: 1.5, y: 1 }, exit: null, checks: [], plates: [], braziers: [], sparks: [], movers: [], monsters: [], crystals: [], boss: null, glooms: [] /* only until the drawing no longer asks for them */, signs: [], bounces: [] }, mon = [];
    for (const rm of rooms) {
      const x0 = L.w, y0 = h - rm.h;
      L.starts.push(x0);
      for (let y = 0; y < h; y++) grid[y] += y < y0 ? '.'.repeat(rm.w) : rm.rows[y - y0];
      const say = (rm.r.say || []).slice();
      for (let c = 0; c < rm.w; c++) for (let y = 0; y < rm.h; y++) if (rm.rows[y][c] === '?') L.signs.push({ x: x0 + c + .5, y: y0 + y + 1, text: say.shift() || '' });
      for (const m of rm.r.mv || []) L.movers.push({ x: m.x + x0, y: m.y + y0, w: m.w || 2, dx: m.dx || 0, dy: m.dy || 0, T: m.T || 5, ph: m.ph || 0, k: m.k || '#' });
      for (const m of rm.r.mon || []) mon.push([m, x0, y0]);
      if (rm.r.boss) L.boss = { ...rm.r.boss, k: 'boss', x0, x1: x0 + rm.w, y0, hp: rm.r.boss.hp || 3, fires: [] };
      L.w += rm.w;
    }
    L.cells = grid.join('').split('');
    L.wind = grid.some(r => r.includes('u')); L.frail = grid.some(r => r.includes('-'));
    for (let x = 0; x < L.w; x++) for (let y = 0; y < h; y++) {
      const c = grid[y][x], at = { x: x + .5, y: y + 1 };
      if (c === 'S') L.spawn = at;
      else if (c === 'E') L.exit = at;
      else if (c === 'K') L.checks.push(at);
      else if (c === 'o') L.braziers.push(at);
      else if (c === 'x') L.crystals.push(at);
      else if (c === '*') L.sparks.push(at);
      else if (PLATES.includes(c)) L.plates.push({ ...at, g: PLATES.indexOf(c) });
    }
    const B = L.boss, addMon = (m, x0, y0, more) => {
      const c = m.x + x0, r = m.y + y0, up = m.up ? 1 : 0, w = BODY[m.k][0], at = (x, y) => y < 0 || y >= h || x < 0 || x >= L.w ? '.' : grid[y][x];
      const free = x => !'#^v!F'.includes(at(x, r)) && !DOORS.includes(at(x, r)) && (up ? at(x, r - 1) === '#' : '#T'.includes(at(x, r + 1)));
      let lo = c, hi = c; // the flat run it stands on (or hangs from), and no further
      if (m.k !== 'climb') { while (free(lo - 1) && lo - 1 >= (m.lo === undefined ? -1 : m.lo + x0)) lo--; while (free(hi + 1) && hi + 1 <= (m.hi === undefined ? L.w : m.hi + x0)) hi++; }
      const mid = (lo + hi + 1) / 2, a = Math.min(mid, lo + w), b = Math.max(mid, hi + 1 - w);
      L.monsters.push({ i: L.monsters.length, k: m.k, up, x: m.k === 'climb' ? c + .5 : clamp(c + .5, a, b), y: up ? r : r + 1, c, r, lo, hi, a, b, dy: m.dy || 0, T: m.T || 4, ph: m.ph || 0, face: m.face || 1, ok: m.k === 'climb' || free(c), ...more });
    };
    for (const m of mon) addMon(...m);
    if (B) {
      B.i = L.monsters.length; addMon(B, B.x0, B.y0); B.lo = L.monsters[B.i].lo; B.hi = L.monsters[B.i].hi;
      for (let j = 0; j < 2; j++) addMon({ ...B, k: 'crawl' }, B.x0, B.y0, { raised: 1 });
      L.braziers.forEach((b, i) => { if (b.x > B.x0 && b.x < B.x1) B.fires.push(i); });
    }
    return L;
  }

  function mkPlayer(id, team, x, y) {
    return { id, team, x, y, px: x, py: y, vx: 0, vy: 0, face: 1, ground: false, coyote: 0, buf: 0, held: false,
      hood: false, flare: 0, cd: 0, dead: 0, deaths: 0, home: false, awake: true, local: true, ride: null, ci: -1, gr: {}, br: {}, safeT: 0 };
  }

  class Game {
    constructor(level) {
      this.L = level; this.t = 0; this.players = [];
      this.ck = -1; this.sp = 0; this.latch = false; this.br = {};
      this.open = [false, false, false, false]; this.count = [0, 0, 0, 0]; this.need = [1, 1, 1, 1];
      this.mv = level.movers.map(() => ({ x: 0, y: 0, px: 0, py: 0 }));
      this.done = false; this.homeT = 0; this.ev = []; this.waves = []; this.hits = 0; this.hitT = -9; this.follow = false; // follow: someone else's page moves the monsters
      this.crystals = level.crystals.map(c => ({ x: c.x, y: c.y, on: false }));
      this.mon = level.monsters.map(d => this.rest({ i: d.i, k: d.k }));
      this.placeMovers(); this.placeMovers();
    }
    add(id, team, opts) {
      const s = this.respawnAt();
      const p = Object.assign(mkPlayer(id, team, s.x, s.y), opts);
      this.players.push(p); return p;
    }
    remove(id) { this.players = this.players.filter(p => p.id !== id); }
    get(id) { return this.players.find(p => p.id === id); }
    respawnAt() { return this.ck >= 0 && this.L.checks[this.ck] ? this.L.checks[this.ck] : this.L.spawn; }
    say(k, p, extra) { if (this.ev.length < 200) this.ev.push({ k, id: p && p.id, x: p ? p.x : 0, y: p ? p.y : 0, ...extra }); }

    radius(p) { return p.dead > 0 || p.hood ? 0 : p.flare > 0 ? FLARE_R : R; }
    // Is (x, y) inside a friend's light, as seen by player p? kind: 0 any friend, 1 a sun, 2 a moon.
    lit(p, x, y, kind, more = 0) {
      for (const q of this.players) {
        if (q === p || q.dead > 0 || q.hood) continue;
        if (kind && q.team !== kind - 1) continue;
        const r = (q.flare > 0 ? FLARE_R : R) + more, dx = q.x - x, dy = q.y - .5 - y;
        if (dx * dx + dy * dy <= r * r) return true;
      }
      const F = this.L.braziers;
      for (let i = 0; i < F.length; i++) {
        const b = F[i], dx = b.x - x, dy = b.y - .5 - y;
        if (dx * dx + dy * dy <= BURN_R * BURN_R && this.t - this.br[i] < BURN && this.t >= this.br[i] - 1) return true;
      }
      if (this.crystals.length) for (const b of this.crystals) if (b.on) { const r = CR + more, dx = b.x - x, dy = b.y - .5 - y; if (dx * dx + dy * dy <= r * r) return true; }
      return false;
    }
    // Lit, with a moment of forgiveness after the light leaves.
    litG(p, c, r, kind) {
      const k = c * 256 + r;
      if (this.lit(p, c + .5, r + .5, kind)) { p.gr[k] = this.t; return true; }
      return p.gr[k] !== undefined && this.t - p.gr[k] < GRACE;
    }
    tile(c, r) { return c < 0 || c >= this.L.w ? '#' : r < 0 || r >= this.L.h ? '.' : this.L.cells[r * this.L.w + c]; }
    // Solid from every side for p?
    solid(p, c, r) {
      const t = this.tile(c, r);
      if (t === '.') return false;
      if (t === '#') return true;
      const d = DOORS.indexOf(t);
      if (d >= 0) return !this.open[d];
      if (t === 'F') return !this.litG(p, c, r, 0);
      return false;
    }
    // Solid from above for p?
    ledge(p, c, r) {
      const t = this.tile(c, r);
      if (t === '.' || t === '#') return false;
      if (t === '=') return this.litG(p, c, r, 0);
      if (t === '-') { const t0 = p.br[c * 256 + r], e = this.t - t0; return !(e >= CRUMBLE && e < CRUMBLE + MEND) && this.litG(p, c, r, 0); }
      if (t === 's') return p.team === 1 && this.litG(p, c, r, 1);
      if (t === 'm') return p.team === 0 && this.litG(p, c, r, 2);
      if (t === '%') {
        const k = -(c * 256 + r) - 1;
        if (!this.lit(p, c + .5, r + .5, 0, SHY)) { p.gr[k] = this.t; return true; }
        return p.gr[k] !== undefined && this.t - p.gr[k] < GRACE;
      }
      return false;
    }

    placeMovers() {
      for (let i = 0; i < this.mv.length; i++) {
        const m = this.L.movers[i], s = (1 - Math.cos(2 * Math.PI * (this.t / m.T + m.ph))) / 2, v = this.mv[i];
        v.px = v.x; v.py = v.y; v.x = m.x + m.dx * s; v.y = m.y + m.dy * s;
      }
    }
    // How far gone a brittle ledge is for p, and how far out the clock spikes are: 0..1.
    brittle(p, c, r) { const e = this.t - p.br[c * 256 + r]; return e >= 0 && e < CRUMBLE + MEND ? Math.min(1, e / CRUMBLE) : 0; }
    spike(c) { const u = (this.t + c / 4) % (IN + OUT); return u < IN - WARN ? 0 : u < IN ? .3 * (u - IN + WARN) / WARN : Math.min(1, .3 + (u - IN) * 9, (IN + OUT - u) * 9); }
    // Crystals shine in anybody's light or a fire's, and pass it on to each other.
    glow() {
      const C = this.crystals; if (!C.length) return;
      for (const c of C) c.on = false;
      for (const c of C.filter(c => this.lit(null, c.x, c.y - .5, 0))) c.on = true;
      for (let k = 0; k < 6; k++) { const go = C.filter(c => !c.on && C.some(b => b.on && (b.x - c.x) ** 2 + (b.y - c.y) ** 2 <= LINK)); if (!go.length) break; for (const c of go) c.on = true; }
    }

    // ---- monsters: a place on their path (q: x, or how far round the climb), what they are doing (st) and for how long (t) ----
    wall(c, r) { const t = this.tile(c, r), d = DOORS.indexOf(t); return t === '#' || t === 'F' || d >= 0 && !this.open[d]; }
    clear(x0, y0, x1, y1) { // nothing solid between, along a row or down a column
      const c0 = Math.floor(Math.min(x0, x1)), c1 = Math.floor(Math.max(x0, x1)), r0 = Math.floor(Math.min(y0, y1)), r1 = Math.floor(Math.max(y0, y1));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (this.wall(c, r)) return false;
      return true;
    }
    // Where the body is, worked out from q, st, t and face alone.
    pose(m) {
      const d = this.L.monsters[m.i], A = AI[m.k];
      if (m.k === 'climb') {
        m.y = d.y + d.dy * (1 - Math.cos(2 * Math.PI * m.q)) / 2; m.x = d.x;
        if (m.st === 'lunge') { let arm = A.arm; const r = Math.floor(m.y - .5); for (let n = 1; n <= 2; n++) if (this.wall(d.c + n * m.face, r)) { arm = Math.min(arm, n - .8); break; } m.x += m.face * arm * Math.sin(Math.PI * Math.min(1, m.t / A.leap)); }
      } else {
        m.x = m.q; m.y = d.y;
        if (d.up) { // hangs from the ceiling: y is the ceiling, until it drops, and then its feet
          const fall = m.st === 'lunge', low = m.st === 'back'; m.up = fall || low ? 0 : 1;
          if (fall || low) { const c = Math.floor(m.q), top = d.y + .5; let r = d.r; while (r < this.L.h + 2 && !this.wall(c, r)) r++; m.y = fall ? Math.min(r, top + 17 * m.t * m.t) : m.t < .6 ? r : r + (top - r) * Math.min(1, (m.t - .6) / .5); m.floor = r; }
        }
      }
    }
    // As the level starts: at its place, not a second old. What a boss raises waits below, long dead.
    rest(m) { const d = this.L.monsters[m.i], b = m.k === 'boss'; Object.assign(m, { face: d.face, st: d.raised ? 'dead' : b ? 'rise' : 'walk', t: d.raised ? 99 : 0, hp: d.raised ? 0 : b ? this.L.boss.hp : 1, up: d.up, on: false, q: m.k === 'climb' ? d.ph : d.x }); this.pose(m); return m; }
    turn(m, st) { m.st = st; m.t = 0; if (LOUD[st]) this.say('mon', null, { st, kind: m.k, i: m.i, x: m.x, y: m.y }); }
    sees(m, d, p) {
      const dx = Math.abs(p.x - m.x), dy = m.y - p.y;
      if (m.k === 'boss') return p.x > this.L.boss.x0 && p.x < this.L.boss.x1;
      if (m.k === 'climb') return dx < AI.climb.see && Math.abs(dy) < 1.5 && this.clear(m.x, m.y - .5, p.x, m.y - .5);
      if (d.up) return dx < 4 && dy < 0 && dy > -7 && p.x > d.lo - 1 && p.x < d.hi + 2 && this.clear(p.x, d.y + .1, p.x, p.y - .3);
      return dx < AI[m.k].see && dy > -.6 && dy < (p.ground ? 1.5 : 2.7) && this.clear(m.x, m.y - .4, p.x, m.y - .4);
    }
    monsters() {
      const DT = PACE / 60; // their clock runs faster or slower than everybody else's
      const L = this.L, B = L.boss; this.waves.length = 0; if (!this.mon.length) return;
      if (!this.follow) for (const m of this.mon) {
        const d = L.monsters[m.i], A = AI[m.k], boss = m.k === 'boss';
        if (m.st === 'dead') { m.t += DT; continue; }
        // It sleeps until somebody comes by. Then: whom does it want (nearest, not in a friend's light), and is it lit for anyone?
        let near = false, aim = null, best = 1e9, shy = false; const ly = m.y + (m.up ? .3 : boss ? -1.2 : -.4);
        for (const p of this.players) if (!(p.dead > 0) && p.awake && (boss ? p.x > B.x0 + 1 && p.x < B.x1 : Math.abs(p.x - m.x) < WAKE && Math.abs(p.y - m.y) < 8)) near = true;
        m.on = near; if (!near && (m.st === 'walk' || m.st === 'idle' || m.st === 'rise' && !m.t)) continue; // it does finish what it was doing
        for (const p of this.players) {
          if (p.dead > 0 || !p.awake) continue; const dx = Math.abs(p.x - m.x);
          if (this.lit(p, m.x, ly, 0)) { shy = true; if (!boss) continue; }
          if (!p.home && dx < best && this.sees(m, d, p)) { best = dx; aim = p; }
        }
        m.t += DT;
        if (boss) { this.bossy(m, d, A, aim, shy); this.pose(m); continue; }
        const air = d.up && !m.up;
        if (shy && !aim && m.st !== 'rise' && !air) { if (m.st !== 'cower') this.turn(m, 'cower'); this.pose(m); continue; }
        // Where on its run would it be nearest to them, and could it touch them from there?
        const c = aim ? clamp(aim.x, d.a, d.b) : 0, can = !!aim && (m.k === 'climb' || Math.abs(aim.x - c) < BODY[m.k][0] + W / 2 + .1), go = !!aim && (can || Math.abs(c - m.q) > .3), dir = aim && aim.x < m.x ? -1 : 1;
        switch (m.st) {
          case 'walk':
            if (go) { m.face = dir; this.turn(m, 'spot'); } else if (aim) { m.face = dir; m.st = 'idle'; m.t = 0; }
            else if (m.k === 'climb') m.q = (m.q + DT / d.T) % 1;
            else { m.q = clamp(m.q + m.face * A.go * DT, d.a, d.b); if (m.face > 0 ? m.q >= d.b : m.q <= d.a) this.turn(m, 'idle'); }
            break;
          case 'idle':
            if (go) { m.face = dir; this.turn(m, 'spot'); } else if (aim) { m.face = dir; m.t = 0; }
            else if (m.t > .6) { if (m.k !== 'climb') { if (m.q >= d.b) m.face = -1; else if (m.q <= d.a) m.face = 1; } if (m.k === 'climb' || d.b - d.a > .3) this.turn(m, 'walk'); else if (m.t > 2) { m.face = -m.face; m.t = .7; } }
            break;
          case 'cower': if (aim) { m.face = dir; this.turn(m, 'spot'); } else if (m.t > .4) this.turn(m, 'idle'); break;
          case 'spot': if (m.t >= .25) this.turn(m, go ? 'chase' : 'idle'); break;
          case 'chase':
            if (!go) { this.turn(m, 'idle'); break; }
            if (Math.abs(aim.x - m.x) > .1) m.face = dir;
            if (can && Math.abs(aim.x - m.x) < (d.up ? .7 : A.at)) { this.turn(m, 'wind'); break; }
            if (m.k === 'walk' || m.k === 'crawl' && m.t % .7 < .5) { const s = c - m.q; m.q += Math.sign(s) * Math.min(Math.abs(s), A.run * DT); }
            break;
          case 'wind': if (m.t >= A.wind) this.turn(m, 'lunge'); break;
          case 'lunge':
            if (d.up) { if (m.y >= m.floor) this.turn(m, 'back'); break; }
            if (m.k !== 'climb') m.q = clamp(m.q + m.face * A.v * DT, d.a, d.b);
            if (m.t >= A.leap) this.turn(m, 'back'); break;
          case 'back': if (m.t >= (d.up ? 1.1 : A.back)) this.turn(m, go ? 'chase' : 'idle'); break;
          case 'rise': if (m.t < 1) break; // falls through
          default: this.turn(m, 'idle');
        }
        this.pose(m);
      }
      if (!B) return;
      if (!this.follow && B.fires.length && this.hits < B.hp && this.t - this.hitT > SMOKE && B.fires.every(i => this.t - this.br[i] < BURN && this.br[i] > this.hitT + SMOKE - .1)) this.wound(this.hits + 1, this.t);
      // A slam sends a wave along the floor both ways, for as long as the boss stands still after it.
      const m = this.mon[B.i], e = m.st === 'slam' ? m.t - .15 : m.st === 'back' ? m.t + .2 : -1;
      if (e >= 0) for (const dir of [-1, 1]) { const x = m.x + dir * (.9 + WAVE_V * e); if (x > B.lo && x < B.hi + 1) this.waves.push({ x, y: m.y, dir, t: e }); }
    }
    bossy(m, d, A, aim, lit) {
      const DT = PACE / 60;
      const crew = this.mon.filter(q => this.L.monsters[q.i].raised && q.st !== 'dead').length, dx = aim ? aim.x - m.x : 0, dy = aim ? m.y - aim.y : 9;
      if (m.st === 'rise') { if (m.t >= 1.3) this.turn(m, 'idle'); }
      else if (m.st === 'hit') { if (m.t >= 1.2) this.turn(m, 'chase'); }
      else if (m.st === 'cast') { if (m.t >= .9) { const q = this.mon.find(q => this.L.monsters[q.i].raised && q.st === 'dead'); if (q) { const e = this.L.monsters[q.i]; q.q = clamp(m.x + (q.i % 2 ? 3 : -3), e.a, e.b); q.face = q.i % 2 ? -1 : 1; q.hp = 1; this.pose(q); this.turn(q, 'rise'); } this.turn(m, 'chase'); } }
      else if (m.st === 'wind') { if (m.t >= A.wind) this.turn(m, 'slam'); }
      else if (m.st === 'slam') { if (m.t >= .35) this.turn(m, 'back'); }
      else if (m.st === 'back') { if (m.t >= A.back) this.turn(m, 'chase'); }
      else if (crew < Math.min(2, this.hits)) this.turn(m, 'cast');
      else if (!aim) { if (m.st !== 'idle') this.turn(m, 'idle'); }
      else {
        const s = clamp(aim.x, d.a, d.b) - m.q, st = Math.abs(s) > .05 ? 'chase' : 'idle';
        if (Math.abs(dx) > .15) m.face = dx < 0 ? -1 : 1;
        if (Math.abs(dx) < A.at && dy > -.6 && dy < 2.7) this.turn(m, 'wind');
        else { if (m.st !== st) this.turn(m, st); m.q += Math.sign(s) * Math.min(Math.abs(s), (A.run + .35 * this.hits) * (lit ? .45 : 1) * DT); } // a friend's light only slows this one
      }
    }
    // The boss takes its nth hit, at time t: its fires go out, what it raised crumbles, and the last one opens D.
    wound(n, t) {
      const B = this.L.boss; if (!B || n <= this.hits) return;
      this.hits = Math.min(n, B.hp); this.hitT = t; for (const i of B.fires) delete this.br[i];
      const m = this.mon[B.i]; m.hp = B.hp - this.hits; this.turn(m, m.hp > 0 ? 'hit' : 'dead');
      for (const q of this.mon) if (this.L.monsters[q.i].raised && q.st !== 'dead') { q.hp = 0; this.turn(q, 'dead'); }
      if (m.hp <= 0 && !this.latch) { this.latch = true; this.say('latch', this.players[0]); }
    }
    // Monsters that are not where everyone knows they started, as plain numbers: i, place, state and facing, time.
    packMon() { const o = []; for (const m of this.mon) { const d = this.L.monsters[m.i]; if ((m.t > 0 || m.q !== (m.k === 'climb' ? d.ph : d.x) || m.st !== (m.k === 'boss' ? 'rise' : 'walk')) && !(d.raised && m.st === 'dead' && m.t > 9)) o.push(m.i, Math.round(m.q * 100), STATES.indexOf(m.st) * 2 + (m.face > 0 ? 1 : 0), Math.round(Math.min(m.t, 20) * 50)); } return o; }
    setMon(i, q, st, face, t) {
      const m = this.mon[i], d = this.L.monsters[i]; if (!m || !STATES.includes(st)) return;
      m.q = m.k === 'climb' ? (q % 1 + 1) % 1 : clamp(q, d.a, d.b); m.face = face < 0 ? -1 : 1; m.t = t;
      if (m.st !== st) { m.st = st; this.pose(m); this.turn(m, st); m.t = t; }
      if (m.k !== 'boss') m.hp = st === 'dead' ? 0 : 1; this.pose(m);
    }

    awakeCount() { let n = 0; for (const p of this.players) if (p.awake) n++; return Math.max(1, n); }

    plates() {
      const n = this.awakeCount(), half = Math.max(1, Math.floor(n / 2)), C = this.count, N = this.need, P = this.L.plates;
      N[0] = N[1] = N[2] = half; N[3] = n; C[0] = C[1] = C[2] = C[3] = 0;
      if (P.length) for (const p of this.players) {
        if (p.dead > 0 || !p.awake || !(p.ground || p.ride !== null)) continue;
        let on = 0;
        for (const q of P) if (Math.abs(p.x - q.x) < .75 && p.y > q.y - 3.8 && p.y < q.y + .1) on |= 1 << q.g;
        for (let g = 0; g < 4; g++) if (on >> g & 1) C[g]++;
      }
      if (!this.latch && this.count[3] >= n && P.some(q => q.g === 3)) { this.latch = true; this.say('latch', this.players[0]); }
      for (let g = 0; g < 4; g++) {
        const o = g === 3 ? this.latch : this.count[g] >= this.need[g];
        if (o !== this.open[g]) { this.open[g] = o; if (g < 3) this.say(o ? 'open' : 'close', this.players[0], { g }); }
      }
    }

    step(inputs) {
      this.t += DT; this.placeMovers(); this.plates(); this.glow(); this.monsters();
      const order = this.order = this.order || []; order.length = 0; // lowest first
      for (const p of this.players) { let i = order.length; while (i && order[i - 1].y < p.y) { order[i] = order[i - 1]; i--; } order[i] = p; }
      for (const p of order) if (p.local) this.move(p, inputs[p.id] || {});
      this.shared();
      for (const p of this.players) { p.px = p.x; p.py = p.y; }
    }

    // Facts everyone agrees on: checkpoints, sparks, braziers, everybody home.
    shared() {
      const L = this.L, n = this.awakeCount();
      for (const p of this.players) {
        if (p.dead > 0) continue;
        if (p.local) {
          if (POSTS) for (let i = p.ci + 1; i < L.checks.length; i++) { const c = L.checks[i]; if (Math.abs(p.x - c.x) < .9 && Math.abs(p.y - c.y) < 1.6) { p.ci = i; this.say('touch', p); } }
          for (let i = 0; i < L.sparks.length; i++) { const s = L.sparks[i]; if (!(this.sp >> i & 1) && Math.abs(p.x - s.x) < .75 && Math.abs(p.y - .45 - (s.y - .5)) < .85) { this.sp |= 1 << i; this.say('spark', p); } }
          for (let i = 0; i < L.braziers.length; i++) {
            const b = L.braziers[i]; if (L.boss && this.t - this.hitT < SMOKE && L.boss.fires.includes(i)) continue; // still smoking
            if (Math.abs(p.x - b.x) < .8 && Math.abs(p.y - .45 - (b.y - .5)) < .95) { if (!(this.t - this.br[i] < BURN)) this.say('brazier', p); this.br[i] = this.t; }
          }
        }
        p.home = !!L.exit && Math.abs(p.x - L.exit.x) < 1.6 && p.y > L.exit.y - 2.6 && p.y < L.exit.y + .1;
      }
      const need = n <= 2 ? n : Math.max(2, Math.ceil(n / 2));
      for (let i = L.checks.length - 1; i > this.ck; i--) {
        let k = 0; for (const p of this.players) if (p.awake && p.ci >= i) k++;
        if (k >= need) { this.ck = i; this.say('check', { id: 0, x: L.checks[i].x, y: L.checks[i].y }); break; }
      }
      let all = true, any = false;
      for (const p of this.players) if (p.awake) { any = true; if (!p.home || p.dead > 0) all = false; }
      this.homeT = all && any ? this.homeT + DT : 0;
      if (this.homeT > .5 && !this.done) { this.done = true; this.say('win', this.players[0]); }
    }

    // One falls, all fall, if they play it that way.
    together(p) { if (FATE && !this.done) for (const q of this.players) if (q !== p && q.local && !q.home) this.kill(q, 'back'); }
    kill(p, why) {
      if (p.dead > 0) return;
      p.dead = why === 'back' ? .35 : .85; p.deaths += why === 'back' ? 0 : 1;
      p.why = why; p.vx = p.vy = 0; p.ride = null; p.flare = 0; this.say(why === 'back' ? 'back' : 'die', p, { why });
      if (why !== 'back') this.together(p);
    }

    move(p, i) {
      if (p.cd > 0) p.cd -= DT;
      if (p.flare > 0) p.flare = Math.max(0, p.flare - DT);
      if (p.dead > 0) {
        p.dead -= DT; p.held = !!i.j;
        if (p.dead <= 0) { const s = this.respawnAt(); p.dead = 0; p.x = p.px = s.x; p.y = p.py = s.y; p.hood = false; p.gr = {}; p.br = {}; p.ground = false; this.say('spawn', p); }
        return;
      }
      if (i.re) { this.kill(p, 'back'); return; }
      if (i.hood) { p.hood = !p.hood; if (p.hood) p.flare = 0; this.say(p.hood ? 'hood' : 'unhood', p); }
      if (i.flare && p.cd <= 0) { p.hood = false; p.flare = FLARE_T; p.cd = FLARE_CD; this.say('flare', p); }

      // Ride whatever we stood on last frame.
      if (p.ride !== null) {
        let dx = 0, ty = null;
        if (typeof p.ride === 'number') { const m = this.mv[p.ride]; dx = m.x - m.px; ty = m.y; }
        else { const q = this.get(p.ride); if (q && !(q.dead > 0) && !q.home && !this.rides(q, p)) { dx = q.x - q.px; ty = q.y - H; } }
        if (ty !== null && Math.abs(dx) < 1.3 && Math.abs(ty - p.y) < 1.1) {
          this.moveX(p, dx);
          if (!this.hitsSolid(p, p.x, ty)) { p.y = ty; p.vy = 0; }
        } else p.ride = null;
      }

      const want = (i.r ? 1 : 0) - (i.l ? 1 : 0);
      const acc = (p.ground ? 62 : 40) * DT;
      if (want) { p.face = want; p.vx += Math.sign(want * RUN - p.vx) * Math.min(acc, Math.abs(want * RUN - p.vx)); }
      else p.vx -= Math.sign(p.vx) * Math.min((p.ground ? 70 : 26) * DT, Math.abs(p.vx));

      p.coyote = p.ground ? .09 : p.coyote - DT;
      p.buf = i.j && !p.held ? .11 : p.buf - DT;
      if (p.buf > 0 && p.coyote > 0) { p.vy = -JUMP; p.buf = 0; p.coyote = 0; p.ride = null; p.ground = false; p.cut = true; this.say('jump', p); }
      if (!i.j && p.cut && p.vy < -4) { p.vy *= .45; p.cut = false; }
      if (p.vy >= 0) p.cut = false;
      p.held = !!i.j;

      p.vy = Math.min(VMAX, p.vy + GRAV * DT);
      if (this.L.wind) { const c = Math.floor(p.x), r = Math.floor(p.y - .44); if (this.tile(c, r) === 'u' && this.litG(p, c, r, 0)) { p.vy = Math.max(Math.min(p.vy, 7) - 110 * DT, -7); p.cut = false; } } // a friend's light is wind here
      this.moveX(p, p.vx * DT);
      this.moveY(p, p.vy * DT);

      if (p.y > this.L.h + 1.2) return this.kill(p, 'fall');
      this.hazards(p);
    }

    // Is q standing, directly or through others, on p? Then p can't stand on q too.
    rides(q, p) { for (let i = 0; i < 8 && q && typeof q.ride === 'string'; i++) { if (q.ride === p.id) return true; q = this.get(q.ride); } return false; }
    hitsSolid(p, x, y) {
      const c0 = Math.floor(x - W / 2 + 1e-4), c1 = Math.floor(x + W / 2 - 1e-4), r0 = Math.floor(y - H + 1e-4), r1 = Math.floor(y - 1e-4);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (this.solid(p, c, r) && !this.inside(p, c, r)) return true;
      return false;
    }
    // Already overlapping this tile (a door or fog closed on us)? Then it lets us out.
    inside(p, c, r) { return p.x + W / 2 > c + 1e-3 && p.x - W / 2 < c + 1 - 1e-3 && p.y > r + 1e-3 && p.y - H < r + 1 - 1e-3; }

    moveX(p, dx) {
      if (!dx) return;
      const x = p.x + dx, e = dx > 0 ? x + W / 2 : x - W / 2, c = Math.floor(e);
      const r0 = Math.floor(p.y - H + 1e-3), r1 = Math.floor(p.y - 1e-3);
      for (let r = r0; r <= r1; r++) if (this.solid(p, c, r) && !this.inside(p, c, r)) {
        p.x = dx > 0 ? c - W / 2 - 1e-4 : c + 1 + W / 2 + 1e-4; p.vx = 0; return;
      }
      p.x = x;
    }

    moveY(p, dy) {
      const y = p.y + dy, c0 = Math.floor(p.x - W / 2 + 1e-4), c1 = Math.floor(p.x + W / 2 - 1e-4), was = p.ground, rode = p.ride;
      p.ground = false; p.ride = null;
      if (dy < 0) {
        const r = Math.floor(y - H);
        let hit = false;
        for (let c = c0; c <= c1; c++) if (this.solid(p, c, r) && !this.inside(p, c, r)) hit = true;
        if (hit) {
          // Slip round a corner we only just clipped.
          for (const s of [.12, -.12, .24, -.24]) if (!this.hitsSolid(p, p.x + s, y)) { p.x += s; p.y = y; return; }
          p.y = r + 1 + H + 1e-4; p.vy = 0; return;
        }
        p.y = y; return;
      }
      let top = Infinity, ride = null;
      for (let r = Math.floor(p.y - 1e-3); r <= Math.floor(y); r++) for (let c = c0; c <= c1; c++) {
        if (r < top && ((this.solid(p, c, r) && !this.inside(p, c, r)) || (p.y <= r + 1e-3 && this.ledge(p, c, r))) && p.y <= r + 1e-3) top = r;
      }
      for (let i = 0; i < this.mv.length; i++) {
        const m = this.mv[i], d = this.L.movers[i];
        if (p.x + W / 2 > m.x && p.x - W / 2 < m.x + d.w && p.y <= Math.max(m.py, m.y) + .06 && y >= m.y && m.y < top) {
          if (d.k === '=' && !this.lit(p, m.x + d.w / 2, m.y + .2, 0)) continue;
          top = m.y; ride = i;
        }
      }
      for (const q of this.players) {
        if (q === p || q.dead > 0 || q.home || (!q.ground && rode !== q.id)) continue; // a friend in mid-air is no place to land
        const qt = q.y - H, pt = q.py - H;
        if (Math.abs(q.x - p.x) < W * .92 && p.y <= Math.max(qt, pt) + .08 && y >= qt && qt < top && !this.rides(q, p) && !this.hitsSolid(p, p.x, qt)) { top = qt; ride = q.id; }
      }
      if (top < Infinity && y >= top) {
        const c = Math.floor(p.x), r = Math.floor(top - .5);
        p.y = top; 
        if (ride === null && this.tile(c, r) === 'T' && p.vy > 3) { p.vy = -BOUNCE; p.cut = false; p.coyote = 0; this.say('bounce', p); return; }
        if (!was && p.vy > 5) this.say('land', p, { v: p.vy });
        p.vy = 0; p.ground = true; p.ride = ride;
        if (ride === null) for (let c = c0; c <= c1; c++) if (this.tile(c, top) === '-') { const k = c * 256 + top; if (!(this.t - p.br[k] < CRUMBLE + MEND)) { p.br[k] = this.t; this.say('crumble', p); } }
      } else p.y = y;
    }

    hazards(p) {
      const x0 = p.x - W / 2, x1 = p.x + W / 2, y0 = p.y - H, y1 = p.y;
      for (let r = Math.floor(y0); r <= Math.floor(y1 - 1e-3); r++) for (let c = Math.floor(x0); c <= Math.floor(x1); c++) {
        const t = this.tile(c, r);
        if (t === '^' && x1 > c + .18 && x0 < c + .82 && y1 > r + .55) return this.kill(p, 'thorn');
        if (t === 'v' && x1 > c + .18 && x0 < c + .82 && y0 < r + .42) return this.kill(p, 'thorn');
      }
      for (let c = Math.floor(x0); c <= Math.floor(x1); c++) { const r = Math.floor(y1 - 1e-3); if (this.tile(c, r) === '!' && x1 > c + .18 && x0 < c + .82 && y1 > r + .55 && this.spike(c) > .5) return this.kill(p, 'spike'); }
      for (const w of this.waves) if (Math.abs(p.x - w.x) < W / 2 + .25 && p.y > w.y - .5 && p.y < w.y + .5) return this.kill(p, 'wave');
      for (const m of this.mon) {
        if (SOFT[m.st]) continue;
        const w = BODY[m.k][0] - .05, h = BODY[m.k][1] - .06, top = m.up ? m.y : m.y - h; // a hair kinder than it looks
        if (x1 < m.x - w || x0 > m.x + w || y1 < top || y0 > top + h) continue;
        if (this.lit(p, m.x, m.y + (m.up ? .3 : m.k === 'boss' ? -1.2 : -.4), 0)) p.safeT = this.t;
        else if (this.t - p.safeT > .2 || !p.safeT) return this.kill(p, 'mon');
      }
    }
  }

  // What a party can set before a level, as places in these lists. No choice shuts a level: the way through all of them was
  // walked with the big and the huge light and without any posts too.
  const SET = { light: [1, 1.35, 1.8], flare: [2, 5, 10], pace: [.65, 1, 1.4], posts: [true, false], fate: [false, true], pick: [false, true] }, KEYS = Object.keys(SET), USUAL = [0, 1, 1, 0, 0, 0];
  const setting = a => Array.isArray(a) && a.length === KEYS.length && a.every((v, i) => Number.isInteger(v) && v >= 0 && v < SET[KEYS[i]].length) ? a.slice() : null;
  function tune(a) { a = setting(a) || USUAL; const v = {}; KEYS.forEach((k, i) => { v[k] = SET[k][a[i]]; }); R = 3.1 * v.light; FLARE_R = 6.4 * (v.light > 1 ? .4 + v.light * .6 : 1); FLARE_CD = v.flare; PACE = v.pace; POSTS = v.posts; FATE = v.fate; Object.assign(root.BL, { R, FLARE_R, FLARE_CD }); }
  const LEVELS = [];
  const addLevels = (world, defs) => { for (const d of defs) { d.world = world; LEVELS.push(d); } };
  // The level checker plays with a little less light than people get, so nothing hangs on a hair.
  const tight = (on = true) => { [R, FLARE_R, GRACE, SHY, CR] = on ? [2.9, 6.1, .1, .4, 2.8] : [3.1, 6.4, .3, 0, 3]; };
  root.BL = Object.assign(root.BL || {}, { LEVELS, addLevels, tight, SET, USUAL, setting, tune, W, H, R, FLARE_R, FLARE_T, FLARE_CD, BURN, BURN_R, DT, BODY, STATES, CRYSTAL_R: 3, SMOKE, build, Game });
})(typeof globalThis !== 'undefined' ? globalThis : this);
