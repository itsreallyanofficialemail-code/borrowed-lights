// Borrowed Light: two bots who know the way. They press the same buttons people do, through the same rules.
(function (root) {
  'use strict';
  const BL = root.BL;
  class Bots {
    constructor(k) {
      const d = BL.DEMO[k]; this.idle = 40; this.f = 0; this.i = 0; this.left = 0; this.mi = 0; this.team = 0; this.text = ''; this.hold = 0; this.lost = 0;
      this.runs = d ? d.r.split(',').map(s => s.split(' ').map(Number)) : []; this.marks = d ? d.m.split(',').map(s => s.split(' ').map(Number)) : [];
      if (this.runs.length) { this.left = this.runs[0][2]; this.team = this.runs[0][0]; }
    }
    // What to press for this one step.
    next(g) {
      if (this.idle > 0) { this.idle--; return {}; }
      const r = this.runs[this.i]; if (!r) return {};
      if (this.marks[this.mi] && this.marks[this.mi][0] === this.f) { // between moves: feet back on the mark, however this machine rounds its numbers
        const m = this.marks[this.mi++]; ['me', 'twin'].forEach((id, j) => { const p = g.get(id); if (!p) return; p.gr = {}; const x = m[1 + j * 2], y = m[2 + j * 2]; if (Math.abs(p.x - x) + Math.abs(p.y - y) > .02) { this.lost++; p.x = p.px = x; p.y = p.py = y; p.vx = p.vy = 0; p.dead = 0; } }); g.placeMovers();
        for (let k = 5; k + 3 < m.length; k += 4) { const b = g.mon[m[k]], s = m[k + 2], q = m[k + 1] / 100; if (b && (b.st !== BL.STATES[s >> 1] || Math.abs(b.q - q) > .06)) { this.lost++; g.setMon(m[k], q, BL.STATES[s >> 1], s & 1 ? 1 : -1, m[k + 3] / 50); } } // and the monsters on theirs
      }
      const [t, b] = r; this.team = t; this.f++; if (--this.left <= 0) { this.i++; if (this.runs[this.i]) this.left = this.runs[this.i][2]; }
      this.say(g); return { [t ? 'twin' : 'me']: { l: b & 1, r: b & 2, j: b & 4, flare: b & 8, hood: b & 16 } };
    }
    get who() { return this.team ? 'twin' : 'me'; }
    // One plain line on what is going on.
    say(g) {
      if (--this.hold > 0) return; const p = g.get(this.who), q = g.get(this.team ? 'me' : 'twin'); if (!p || !q) return; const A = p.name, B = q.name, near = (c, r) => g.tile(Math.floor(c), Math.floor(r));
      const mon = g.mon.find(m => m.st !== 'dead' && m.st !== 'walk' && m.st !== 'idle' && Math.hypot(m.x - p.x, m.y - p.y) < 4.5), what = mon && mon.k === 'walk' ? 'skeleton' : 'monster';
      let s = ''; const plate = g.L.plates.find(a => Math.abs(q.x - a.x) < .75 && Math.abs(q.y - a.y) < .2);
      const under = [near(p.x, p.y + .2), near(p.x + p.face * 1.5, p.y + .2), near(p.x + p.face * 1.5, p.y - .5)];
      if (q.flare > 0) s = B + ' flares, so ' + A + ' can stand further away.';
      else if (q.hood) s = B + ' hides the light, so the dark ledge holds ' + A + '.';
      else if (p.ride === q.id) s = A + ' stands on ' + B + ' to get higher.'; else if (q.ride === p.id) s = A + ' carries ' + B + ', and their light comes along.';
      else if (plate && plate.g < 3) s = B + ' stands on the plate to keep the gate open.'; else if (plate) s = 'Both of them on these plates opens the gate for good.';
      else if (Object.keys(g.br).some(i => g.t - g.br[i] < BL.BURN)) s = 'The fire shines for both of them, but only for eight seconds.';
      else if (under.includes('F')) s = B + "'s light clears the night block for " + A + '.';
      else if (under.some(c => c === 's' || c === 'm')) s = 'This ledge only holds ' + A + ', and only in ' + B + "'s light.";
      else if (under.includes('=')) s = A + ' crosses on ' + B + "'s light."; else if (mon) s = mon.k === 'boss' ? 'All the fires at once hurt it. Mind the waves.' : mon.st === 'cower' ? 'The ' + what + ' cowers in ' + B + "'s light while " + A + ' passes.' : 'The ' + what + ' is after ' + A + '. ' + B + "'s light would stop it.";
      else if (g.crystals.some(c => c.on && Math.hypot(c.x - p.x, c.y - p.y) < 4)) s = 'The mirror lanterns pass the light on, and it holds for both of them.';
      else s = A + ' goes ahead while ' + B + ' waits.';
      if (s !== this.text) { this.text = s; this.hold = 80; } else this.hold = 10;
    }
  }
  BL.Bots = Bots;
})(typeof globalThis !== 'undefined' ? globalThis : this);
