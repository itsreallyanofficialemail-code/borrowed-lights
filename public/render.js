// Borrowed Light: the picture. Everything on screen is found art (see CREDITS in ui.js) laid out in layers:
// back walls and trees, stone, things, people, then the night over all of it, and lantern light cut back out of the night.
(function (root) {
  'use strict';
  const BL = root.BL = root.BL || {}, TAU = Math.PI * 2, { sin, cos, abs, min, max, floor, round, hypot, ceil } = Math;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, toward = (a, b, dt, t) => a + (b - a) * (1 - Math.exp(-dt / t)), smooth = k => k * k * (3 - 2 * k), rgba = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
  const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + (c || 0) * 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const canvas = (w, h) => { const c = root.document.createElement('canvas'); c.width = max(1, ceil(w)); c.height = max(1, ceil(h)); return c; };
  const round_ = (g, x, y, w, h, r) => { r = max(0, min(r, w / 2, h / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  // Out of focus: halve the picture n times, then double it back, smoothing each time. Returns a picture half as large. bag keeps the work canvases.
  function haze(src, n, bag) { bag = bag || []; let w = src.width, h = src.height, at = src; const S = [], cv = (i, w, h) => { let c = bag[i]; if (!c || c.width !== ceil(w) || c.height !== ceil(h)) c = bag[i] = canvas(w, h); const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'medium'; g.clearRect(0, 0, c.width, c.height); return c; }; for (let i = 0; i < n; i++) { w = max(1, ceil(w / 2)); h = max(1, ceil(h / 2)); S.push([w, h]); const c = cv(i, w, h); c.getContext('2d').drawImage(at, 0, 0, w, h); at = c; } for (let i = n - 2; i >= 0; i--) { const c = cv(n + i, S[i][0], S[i][1]); c.getContext('2d').drawImage(at, 0, 0, S[i][0], S[i][1]); at = c; } return at; }
  // Even places carry a sun lantern, odd ones a moon lantern.
  const SUN = { main: '#ffc25a', light: '#ffe9b8', dark: '#8a4b1c' }, MOON = { main: '#7cc4ff', light: '#d3ecff', dark: '#1f4d7a' };
  BL.COLORS = [0, 1, 2, 3, 4, 5, 6, 7].map(i => i % 2 ? MOON : SUN); BL.HEROES = ['Knight', 'Ranger', 'Bear', 'Witch', 'Scout', 'Blue Knight', 'Fire Witch', 'Frost Ranger'];
  const DOOR = ['#ffcf4a', '#58b8ff', '#ff6b7c', '#6be08a'], FONT = 'Bricolage,"Avenir Next","Segoe UI",system-ui,sans-serif';
  // look of each world: sky top and bottom, stone colour, how dark the night is, ground, back wall or trees, what stands about
  const W = [
    { sky: ['#232a5c', '#6a5a8c'], stone: '#c8d8f6', night: [86, 92, 144], ground: 'soil', back: 'trees', trees: ['p.dead1', 'p.dead2', 'p.dead3', 'p.crypt', 'p.dead2'], far: '#3a3f74', things: ['graveA', 'graveB', 'graveC', 'cross', 'cross2', 'fence', 'fenceb', 'skullc', 'ribs', 'bone', 'coffin'] },
    { sky: ['#3a2140', '#8c4a44'], stone: '#f6caab', night: [109, 81, 109], ground: 'pave', back: 'wall', walls: ['wall', 'wall_arched', 'wall', 'wall_pillar', 'wall_archedwindow_gated', 'wall_cracked'], far: '#5a3040', things: ['barrel', 'crates', 'boxes', 'pillar', 'keg', 'barrels', 'candles', 'chest'] },
    { sky: ['#16323c', '#58808a'], stone: '#d0f6f2', night: [75, 101, 122], ground: 'soil', back: 'trees', trees: ['p.pineo', 'p.piney', 'p.pineo2', 'p.piney2', 'p.dead1'], far: '#2c4e58', things: ['pumpkin', 'pumpkin2', 'pumpkin3', 'fence', 'postskull', 'cross', 'rubble', 'pumpkin2'] },
    { sky: ['#1d1430', '#4c2c5a'], stone: '#d4b9f6', night: [81, 66, 113], ground: 'pave', back: 'wall', walls: ['wall', 'wall_gated', 'wall_broken', 'wall', 'wall_pillar', 'wall_cracked'], far: '#36244c', things: ['ribs', 'skull', 'bone', 'coffin', 'skullc', 'graveC', 'rubble', 'pillar'] },
    { sky: ['#10304a', '#2f7488'], stone: '#c8e4f6', night: [72, 98, 134], ground: 'pave', back: 'wall', walls: ['wall_window_closed', 'wall', 'wall_shelves', 'wall_scaffold', 'wall_archedwindow_gated', 'wall_pillar'], far: '#1e4a60', things: ['barrel', 'table', 'bench', 'chest', 'coins', 'candles', 'pillard', 'keg'] }
  ];
  const mk = (base, o) => Object.assign({}, W[base], o);
  W.push(mk(3, { sky: ['#2a1a1a', '#7a4a34'], stone: '#f6d5ac', night: [105, 81, 90], far: '#4a2e2a', things: ['ribs', 'bone', 'skull', 'coffin', 'skullc', 'bone', 'graveC'] }), mk(4, { sky: ['#123a3a', '#3a8a78'], stone: '#c6f6e4', night: [68, 105, 115], far: '#1f5450' }),
    mk(1, { sky: ['#2c2440', '#7c5c78'], stone: '#f6dfe9', night: [98, 87, 126], ground: 'plank', walls: ['wall_scaffold', 'wall', 'wall_scaffold', 'wall_broken', 'wall_window_closed'], far: '#483a58' }), mk(0, { sky: ['#1c3a68', '#7ea6cc'], stone: '#c7d9f6', night: [90, 111, 160], far: '#3a5c8c', trees: ['p.dead1', 'p.arch', 'p.dead2', 'p.crypt', 'p.dead3'] }),
    mk(1, { sky: ['#2a2016', '#8a6a34'], stone: '#f6e0aa', night: [102, 90, 94], far: '#4c3c24', walls: ['wall', 'wall_gated', 'wall_shelves', 'wall_pillar', 'wall_arched'], things: ['crates', 'keg', 'barrels', 'chest', 'candles', 'pillar', 'boxes'] }), mk(2, { sky: ['#0c1024', '#34386c'], stone: '#b1bbf6', night: [60, 64, 113], far: '#1e2248', things: ['graveA', 'pumpkin3', 'postskull', 'ribs', 'skullc', 'cross', 'shrinec'] }),
    mk(3, { sky: ['#2c0c1c', '#8a2440'], stone: '#f6b3be', night: [109, 61, 90], far: '#54162c', walls: ['wall_pillar', 'wall_gated', 'wall', 'wall_archedwindow_gated', 'wall_broken'], things: ['pillard', 'skullc', 'ribs', 'coffin', 'skull', 'shrinec'] }));
  BL.LOOK = W;

  // ---- the picture sheets ----
  const A = BL.ART || { files: [], f: {} }, art = { img: [], ready: false }; BL.Art = art;
  art.load = () => art.p || (art.p = Promise.all(A.files.map((n, i) => new Promise(res => { const im = new root.Image(); im.onload = () => { art.img[i] = im; res(); }; im.onerror = () => res(); im.src = 'art/' + n; }))).then(() => { art.ready = A.files.every((_, i) => art.img[i]); return art.ready; }));
  art.has = n => !!A.f[n]; art.f = n => A.f[n];
  // Draw picture n with its anchor on (x, y); k = size of one picture dot. sx < 0 mirrors it.
  art.put = (g, n, x, y, k, sx, sy) => { const f = A.f[n], im = f && art.img[f[0]]; if (!im) return; const u = k * (sx === undefined ? 1 : sx), v = k * (sy === undefined ? abs(sx === undefined ? 1 : sx) : sy); if (u < 0 || v < 0) { g.save(); g.translate(x, y); g.scale(u < 0 ? -1 : 1, v < 0 ? -1 : 1); g.drawImage(im, f[1], f[2], f[3], f[4], -f[5] * abs(u), -f[6] * abs(v), f[3] * abs(u), f[4] * abs(v)); g.restore(); } else g.drawImage(im, f[1], f[2], f[3], f[4], x - f[5] * u, y - f[6] * v, f[3] * u, f[4] * v); };
  // Fill a box with picture n, or a part of it.
  art.fill = (g, n, x, y, w, h, a, b, c, d) => { const f = A.f[n], im = f && art.img[f[0]]; if (im) g.drawImage(im, f[1] + (a || 0), f[2] + (b || 0), c || f[3], d || f[4], x, y, w, h); };
  // The same picture in one flat colour (signs, shadows).
  const tints = new Map(); art.tint = (n, col) => { const key = n + col; let c = tints.get(key); const f = A.f[n]; if (!c && f && art.img[f[0]]) { c = canvas(f[3], f[4]); const g = c.getContext('2d'); art.fill(g, n, 0, 0, f[3], f[4]); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, f[3], f[4]); tints.set(key, c); } return c; };
  art.sign = (g, n, x, y, size, col) => { const c = art.tint('ic.' + n, col || '#fff'); if (c) { const k = size / max(c.width, c.height); g.drawImage(c, x - c.width * k / 2, y - c.height * k / 2, c.width * k, c.height * k); } };

  // Colour a layer without touching its empty parts.
  function stain(cv, col, a) { const g = cv.getContext('2d'), keep = work(0, cv.width, cv.height); keep.getContext('2d').drawImage(cv, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = a === undefined ? 1 : a; g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, cv.width, cv.height); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(keep, 0, 0); g.globalCompositeOperation = 'source-over'; }

  // ---- light ----
  const soft = new Map(); // a plain soft ball
  function glow(col) { let c = soft.get(col); if (!c) { c = canvas(64, 64); const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, rgba(col, 1)); q.addColorStop(.25, rgba(col, .55)); q.addColorStop(.6, rgba(col, .14)); q.addColorStop(1, rgba(col, 0)); g.fillStyle = q; g.fillRect(0, 0, 64, 64); soft.set(col, c); } return c; }
  // Lantern light: bright near the flame, rays through the lantern's bars, and a clear edge where it stops holding you.
  const RIM = 1.22, pools = {};
  function pool(kind) {
    if (pools[kind]) return pools[kind]; const N = 256, c = canvas(N, N), g = c.getContext('2d'), im = g.createImageData ? g.createImageData(N, N) : null; if (!im || !im.data) return pools[kind] = c;
    const [r, gg, b] = kind === 'moon' ? [196, 226, 255] : kind === 'fire' ? [255, 206, 140] : kind === 'teal' ? [170, 255, 232] : [255, 232, 188], ray = []; for (let i = 0; i < 360; i++) { let v = 0; for (const [f, a, p] of [[4, .5, .4], [9, .3, 1.7], [17, .22, 4], [31, .12, 2.2]]) v += a * sin(i / 360 * TAU * f + p); ray[i] = v; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = (x + .5) / N * 2 - 1, dy = (y + .5) / N * 2 - 1, d = hypot(dx, dy) * RIM, i = (y * N + x) * 4, a = ray[floor((Math.atan2(dy, dx) / TAU + 1) * 360) % 360]; if (d >= RIM) continue;
      let v = d < 1 ? .62 + .38 * Math.pow(1 - d, 1.4) + a * .12 * smooth(clamp((d - .25) / .5, 0, 1)) : 0; const edge = 1 - smooth(clamp((d - .93) / (RIM - .93), 0, 1)); v = (d < 1 ? v : .62 + a * .12) * edge; const warm = clamp(d, 0, 1);
      im.data[i] = clamp((r + (255 - r) * (1 - warm)) * v, 0, 255); im.data[i + 1] = clamp((gg + (255 - gg) * (1 - warm) * .8) * v, 0, 255); im.data[i + 2] = clamp((b + (255 - b) * (1 - warm) * .5) * v, 0, 255); im.data[i + 3] = 255 * clamp(v * 1.6, 0, 1); }
    g.putImageData(im, 0, 0); return pools[kind] = c;
  }

  // ---- stone, painted in squares of 10 tiles and kept ----
  const N = 10, spare = []; // work canvases, used again and again
  const work = (i, w, h) => { w = max(1, ceil(w)); h = max(1, ceil(h)); let c = spare[i]; if (!c) c = spare[i] = canvas(w, h); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); return c; };
  class Ground {
    constructor(G, look, tp) { this.L = G.L; this.w = look; this.tp = tp; this.m = new Map(); this.age = 0; this.most = clamp(floor(9e7 / (N * N * tp * tp * 4)), 12, 40); const L = G.L, D = this.deep = []; for (let r = 0; r < L.h; r++) { D[r] = new Uint8Array(L.w); for (let c = 0; c < L.w; c++) D[r][c] = L.grid[r][c] === '#' ? 9 : 0; }
      for (let n = 1; n < 6; n++) for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) if (D[r][c] === 9) { let near = false; for (let y = -1; y <= 1 && !near; y++) for (let x = -1; x <= 1; x++) { const q = r + y < 0 ? 0 : r + y >= L.h || c + x < 0 || c + x >= L.w ? 9 : D[r + y][c + x]; if (q === n - 1) { near = true; break; } } if (near) D[r][c] = n; } }
    s(c, r) { return r < 0 ? 0 : c < 0 || c >= this.L.w || r >= this.L.h ? 1 : this.L.grid[r][c] === '#' ? 1 : 0; }
    get(cx, cy) { const k = cx + ',' + cy; let e = this.m.get(k); if (!e) { if (this.m.size >= this.most) { let old = null; for (const [q, v] of this.m) if (!old || v.t < old[1].t) old = [q, v]; this.m.delete(old[0]); } e = { c: this.paint(cx, cy) }; this.m.set(k, e); } e.t = ++this.age; return e.c; }
    paint(cx, cy) {
      const tp = this.tp, k = tp / 96, w = this.w, c0 = cx * N, r0 = cy * N; let any = false; for (let r = r0 - 1; r < r0 + N + 2 && !any; r++) for (let c = c0 - 2; c < c0 + N + 2; c++) if (this.s(c, r)) { any = true; break; } if (!any) return null;
      const cv = work(1, (N + 2) * tp, (N + 4) * tp), g = cv.getContext('2d'); g.setTransform(tp, 0, 0, tp, (1 - c0) * tp, (3 - r0) * tp);
      // things standing about, a little dim so nobody takes them for part of the puzzle
      const L = this.L, busy = (c, r) => { const t = r < 0 || r >= L.h || c < 0 || c >= L.w ? '#' : L.grid[r][c]; return t !== '.'; };
      for (let r = r0; r < r0 + N + 3; r++) for (let c = c0 - 2; c < c0 + N + 2; c++) if (this.s(c, r) && !this.s(c, r - 1) && r > 0 && c > 0 && c < L.w && r <= L.h && !busy(c, r - 1) && !busy(c - 1, r - 1) && hash(c, r, 7) < .24 && !(hash(c - 1, r, 7) < .24)) { const n = 'p.' + w.things[floor(hash(c, r, 8) * w.things.length)], f = A.f[n]; if (!f) continue; const hh = f[4] / 96; let room = true; for (let y = 1; y <= ceil(hh); y++) if (this.s(c, r - y) || !y) room = false; if (room && this.s(c - 1, r) && !this.s(c - 1, r - 1)) art.put(g, n, c + .2 + hash(c, r, 9) * .4, r + .02, 1 / 96, hash(c, r, 10) < .5 ? .9 : -.9); }
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(28,22,52,.42)'; g.fillRect(c0 - 2, r0 - 3, N + 4, N + 6); g.globalCompositeOperation = 'source-over';
      const st = work(2, cv.width, cv.height), s = st.getContext('2d'); s.setTransform(tp, 0, 0, tp, (1 - c0) * tp, (3 - r0) * tp);
      for (let r = r0 - 1; r < r0 + N + 2; r++) for (let c = c0 - 1; c < c0 + N + 1; c++) if (this.s(c, r)) art.fill(s, 'plain', c - .004, r - .004, 1.012, 1.012, 2, 2, 8, 8);
      let nb = 0; while (A.f['brick.' + nb]) nb++;
      s.globalCompositeOperation = 'source-atop'; for (let r = r0 - 3; r < r0 + N + 3; r++) for (let c = c0 - 3; c < c0 + N + 3; c++) if (hash(c, r, 3) < .62) art.put(s, 'brick.' + floor(hash(c, r, 4) * nb), c + hash(c, r, 5) * .5, r + .12 + hash(c, r, 6) * .5, 1 / 96, 1.12);
      s.globalCompositeOperation = 'source-over';
      const each = f => { for (let r = r0 - 1; r < r0 + N + 2; r++) for (let c = c0 - 1; c < c0 + N + 1; c++) if (this.s(c, r)) f(c, r, r >= 0 && r < L.h && c >= 0 && c < L.w ? this.deep[r][c] : 5); };
      each((c, r) => { if (!this.s(c, r + 1)) art.fill(s, 'foot.' + (abs(c) % 2), c, r + 1 - .3, 1.004, .3); if (!this.s(c, r - 1)) art.fill(s, 'cap.' + (abs(c) % 2), c, r + .1, 1.004, .42); });
      stain(st, w.stone);
      { const m = work(3, N + 4, N + 6), q = m.getContext('2d'), im = q.createImageData(N + 4, N + 6); if (im && im.data) { for (let y = 0; y < N + 6; y++) for (let x = 0; x < N + 4; x++) { const c = c0 - 2 + x, r = r0 - 4 + y, d = r < 0 ? 0 : c < 0 || c >= L.w || r >= L.h ? 5 : this.deep[r][c], i = (y * (N + 4) + x) * 4; im.data[i] = 16; im.data[i + 1] = 12; im.data[i + 2] = 32; im.data[i + 3] = 255 * [0, .06, .36, .62, .82, .9, .9][min(6, d)]; } q.putImageData(im, 0, 0); s.setTransform(tp, 0, 0, tp, (1 - c0) * tp, (3 - r0) * tp); s.globalCompositeOperation = 'source-atop'; s.imageSmoothingEnabled = true; s.drawImage(m, c0 - 2, r0 - 4, N + 4, N + 6); s.globalCompositeOperation = 'source-over'; } }
      // soft shade where the depth changes, so the steps don't show
      each((c, r) => { for (const [x, y, a, b] of [[-1, 0, .26, 1], [1, 0, .26, 1]]) if (!this.s(c + x, r)) { const q = s.createLinearGradient(x < 0 ? c : c + 1, 0, x < 0 ? c + .3 : c + .7, 0); q.addColorStop(0, x < 0 ? 'rgba(255,240,220,.22)' : 'rgba(14,10,30,.5)'); q.addColorStop(1, 'rgba(14,10,30,0)'); s.fillStyle = q; s.fillRect(x < 0 ? c : c + .7, r, .3, 1); } });
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(st, 0, 0); // (dimmed things lie under the stone)
      const back = cv, out = work(4, cv.width, cv.height), o = out.getContext('2d'); o.drawImage(back, 0, 0); o.setTransform(tp, 0, 0, tp, (1 - c0) * tp, (3 - r0) * tp);
      o.strokeStyle = '#120d20'; o.lineWidth = .05; o.lineCap = 'square'; o.beginPath(); each((c, r) => { if (!this.s(c - 1, r)) { o.moveTo(c, r); o.lineTo(c, r + 1); } if (!this.s(c + 1, r)) { o.moveTo(c + 1, r); o.lineTo(c + 1, r + 1); } if (!this.s(c, r + 1)) { o.moveTo(c, r + 1); o.lineTo(c + 1, r + 1); } }); o.stroke();
      // the strip people walk on, seen a little from above
      const pv = work(5, out.width, out.height), p = pv.getContext('2d'); p.setTransform(tp, 0, 0, tp, (1 - c0) * tp, (3 - r0) * tp); each((c, r) => { if (this.s(c, r - 1)) return; const kinds = w.ground === 'pave' ? 6 : w.ground === 'soil' ? 4 : 2, n = w.ground + '.' + floor(hash(c, r, 11) * kinds), f = A.f[n]; if (!f) return; const h = f[4] / 96; art.fill(p, n, c, r - h * .5 + .03, 1.004, h); });
      stain(pv, w.stone, .55);
      o.setTransform(1, 0, 0, 1, 0, 0); o.drawImage(pv, 0, 0); o.setTransform(tp, 0, 0, tp, (1 - c0) * tp, (3 - r0) * tp); o.lineWidth = .04; o.beginPath(); each((c, r) => { if (!this.s(c, r - 1)) { o.moveTo(c, r - .12); o.lineTo(c + 1, r - .12); if (!this.s(c - 1, r)) { o.moveTo(c, r - .12); o.lineTo(c, r + .2); } if (!this.s(c + 1, r)) { o.moveTo(c + 1, r - .12); o.lineTo(c + 1, r + .2); } } }); o.stroke();
      const end = canvas(N * tp, N * tp); end.getContext('2d').drawImage(out, -tp, -3 * tp); return end;
    }
  }

  const DARK = { hurt: '#ff5a4a' };
  class Render {
    constructor(cv) { this.cv = cv; this.g = cv.getContext('2d', { alpha: false }) || cv.getContext('2d'); this.cam = { x: 0, y: 0, ease: 0, set: false }; this.P = new Map(); this.parts = []; this.rings = []; this.labels = new Map(); this.clock = 0; this.shake = 0; this.world = 0; this.motes = []; for (let i = 0; i < 40; i++) this.motes.push({ x: hash(i, 1, 1), y: hash(i, 2, 1), v: hash(i, 3, 1), p: hash(i, 4, 1) * TAU, s: .5 + hash(i, 5, 1) }); art.load(); }
    resize(w, h, dpr) {
      w = max(80, w); h = max(80, h); dpr = min(2, dpr || 1, max(1, Math.sqrt(3.4e6 / (w * h)))); this.w = w; this.h = h; this.dpr = dpr; this.cw = round(w * dpr); this.ch = round(h * dpr); this.cv.width = this.cw; this.cv.height = this.ch;
      const ts = h > w ? max(w / 11, h / 30) : min(h / 11, w / 18.5); this.tp = max(12, round(ts * dpr)); this.ts = this.tp / dpr; this.lm = canvas(this.cw / 4, this.ch / 4); this.mist = canvas(this.cw / 8, this.ch / 8); this.labels.clear(); this.back = null; this.cam.set = false; if (this.game) this.ground = new Ground(this.game, this.look_, this.tp);
    }
    get look_() { return W[this.world] || W[0]; }
    setLevel(game) {
      this.game = game; const L = game.L; this.world = clamp(game.world | 0, 0, W.length - 1); this.back = null; this.ground = new Ground(game, this.look_, this.tp); this.P.clear(); this.parts.length = 0; this.rings.length = 0; this.cam.set = false; this.homeK = 0;
      this.runs = []; this.fog = []; this.spikes = []; this.doors = []; this.caps = []; this.plates = []; this.drafts = []; const seen = new Set();
      for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) { const t = L.grid[r][c];
        if ('=sm%-'.includes(t)) this.runs.push({ t, r, c, k: 0, mine: 0, fresh: true, by: null });
        else if (t === 'F') this.fog.push({ c, r, k: 0, v: floor(hash(c, r, 1) * 2), p: hash(c, r, 2) * TAU, fresh: true });
        else if (t === '^' || t === 'v' || t === '!') this.spikes.push({ c, r, t }); else if (t === 'T') this.caps.push({ c, r, h: 1, v: 0 });
        else if (t === 'u') { const q = this.drafts.find(d => d.c === c && d.r1 === r); if (q) q.r1 = r + 1; else this.drafts.push({ c, r0: r, r1: r + 1, k: 0 }); }
        else if ('ABCD'.includes(t) && !seen.has(r * 1000 + c)) { let e = c, f = r; while (e + 1 < L.w && L.grid[r][e + 1] === t) e++; while (f + 1 < L.h && L.grid[f + 1][c] === t) f++; for (let y = r; y <= f; y++) for (let x = c; x <= e; x++) seen.add(y * 1000 + x); this.doors.push({ g: 'ABCD'.indexOf(t), c, r, w: e - c + 1, h: f - r + 1, o: 0 }); } }
      for (const p of L.plates.slice().sort((a, b) => a.y - b.y || a.x - b.x)) { const q = this.plates[this.plates.length - 1]; if (q && q.g === p.g && q.y === p.y && abs(q.x1 + .5 - p.x) < .01) q.x1 = p.x + .5; else this.plates.push({ g: p.g, y: p.y, x0: p.x - .5, x1: p.x + .5, d: 0 }); }
      this.ck = L.checks.map(() => 0); this.burn = L.braziers.map(() => 0); this.mvk = L.movers.map(() => 0); this.signK = L.signs.map(() => 0); this.got = L.sparks.map(() => 0); this.mirror = (game.crystals || []).map(() => 0); this.mon = (game.mon || []).map(() => ({ run: 0, x: 0, lit: 0 }));
    }

    // ---- sparks, smoke, rings ----
    add(o) { if (this.parts.length > 260) this.parts.shift(); this.parts.push(o); }
    burst(x, y, n, col, o) { o = o || {}; if (this.calm) n = ceil(n / 3); for (let i = 0; i < n; i++) { const a = o.a === undefined ? Math.random() * TAU : o.a + (Math.random() - .5) * (o.fan || 1), v = (o.v || 2) * (.4 + Math.random() * .8), l = (o.life || .6) * (.6 + Math.random() * .6); this.add({ x: x + (Math.random() - .5) * (o.w || .2), y: y + (Math.random() - .5) * (o.h || .2), vx: cos(a) * v, vy: sin(a) * v, g: o.g || 0, l, life: l, s: (o.s || .2) * (.6 + Math.random() * .8), col, kind: o.kind || 'glow', r: Math.random() * TAU }); } }
    ring(x, y, r, col, life) { this.rings.push({ x, y, r, col, l: life, life }); if (this.rings.length > 16) this.rings.shift(); }
    slot(p) { return ((p.slot === undefined ? p.team || 0 : p.slot) % 8 + 8) % 8; }
    state(p) { let s = this.P.get(p.id); if (!s) { s = { run: 0, x: p.x, y: p.y, rad: 0, dead: 0, puff: -9, up: 0, act: null, at: 0, seed: this.P.size * 1.7, sw: 0, sv: 0, ember: 0, hood: 0, was: true, sleep: 0 }; this.P.set(p.id, s); } return s; }
    fx(ev) {
      if (!this.game || !ev) return; const { k, x, y } = ev, p = this.game.get(ev.id), C = p ? BL.COLORS[this.slot(p)] : SUN, s = p && this.state(p), dust = '#cbbba6';
      if (k === 'jump') this.burst(x, y, 5, dust, { kind: 'dust', a: -Math.PI / 2, fan: 2.8, v: 1.5, g: 4, s: .16, life: .4, w: .4 });
      else if (k === 'land') { const v = clamp((ev.v || 8) / 14, .3, 1.1); if (s) { s.act = 'land'; s.at = this.clock; } this.burst(x, y, round(5 + 6 * v), dust, { kind: 'dust', a: -Math.PI / 2, fan: 3.4, v: 2.2 * v, g: 2, s: .18, life: .45, w: .6 }); }
      else if (k === 'bounce') { let b = null, d = 2; for (const c of this.caps) { const e = abs(c.c + .5 - x) + abs(c.r + .5 - y); if (e < d) { d = e; b = c; } } if (b) b.v = 15; this.burst(x, y - .2, 10, '#ffb45e', { a: -Math.PI / 2, fan: 2, v: 4, g: 6, s: .3, life: .6 }); }
      else if (k === 'die' || k === 'back') { this.puff(x, y, C, k === 'back'); if (s) s.puff = this.clock; if (k === 'die' && ev.mine !== false && this.meId === ev.id) this.shake = .28; }
      else if (k === 'spawn') { this.ring(x, y - .5, 1.3, C.light, .5); this.burst(x, y - .5, 14, C.main, { v: 2.4, s: .3, life: .7 }); }
      else if (k === 'flare') { if (s) { s.act = 'flare'; s.at = this.clock; } this.ring(x, y - .5, BL.FLARE_R, C.light, .5); this.burst(x, y - .6, 26, C.light, { v: 8, s: .36, life: .6 }); }
      else if (k === 'hood' || k === 'unhood') this.burst(x, y - .6, 8, k === 'hood' ? '#5a4c80' : C.light, { kind: k === 'hood' ? 'dust' : 'glow', v: 1.4, s: .26, life: .5 });
      else if (k === 'spark') { this.ring(x, y - .5, 1.4, '#ffe28a', .5); this.burst(x, y - .5, 22, '#ffdf7a', { v: 4.4, s: .34, life: .8, g: 5 }); }
      else if (k === 'brazier') { this.ring(x, y - .5, BL.BURN_R || 4.3, '#ffb45e', .6); this.burst(x, y - .8, 22, '#ff9c3c', { a: -Math.PI / 2, fan: 1.6, v: 4, s: .36, life: .9, g: -1 }); }
      else if (k === 'touch') this.burst(x, y - 1.2, 6, '#fff0c0', { v: 1.4, s: .26, life: .6 });
      else if (k === 'check') { this.ring(x, y - 1.2, 2.4, '#ffe39a', .7); this.burst(x, y - 1.3, 26, '#ffe39a', { v: 3.2, s: .34, life: 1.1, g: 1 }); }
      else if (k === 'open' || k === 'close' || k === 'latch') { const q = k === 'latch' ? 3 : ev.g; if (DOOR[q]) for (const d of this.doors) if (d.g === q) this.burst(d.c + d.w / 2, d.r + d.h - .2, k === 'close' ? 10 : 14, k === 'close' ? dust : DOOR[q], { kind: k === 'close' ? 'dust' : 'glow', v: 2.4, s: .24, life: .7, w: d.w + .6 }); }
      else if (k === 'win') { const e = this.game.L.exit || { x, y }; for (const q of this.game.players) { const z = this.state(q); z.act = 'cheer'; z.at = this.clock; } for (let i = 0; i < 9; i++) this.burst(e.x, e.y - 1, 9, ['#ffd257', '#7cc4ff', '#ff7c8c', '#7ee29a'][i % 4], { v: 8, s: .34, life: 1.6, g: 5, a: -Math.PI / 2, fan: 2.6 }); }
      else if (k === 'mon') { if (ev.st === 'spot') this.mark(ev.x, ev.y - (ev.kind === 'boss' ? 3 : ev.kind === 'crawl' ? .9 : 1.5)); else if (ev.st === 'lunge') this.burst(ev.x, ev.y, 6, dust, { kind: 'dust', v: 2, s: .2, life: .4 }); else if (ev.st === 'slam') { this.shake = .35; this.burst(ev.x, ev.y, 24, dust, { kind: 'dust', a: -Math.PI / 2, fan: 3, v: 5, g: 6, s: .3, life: .7, w: 1.6 }); } else if (ev.st === 'hit' || ev.st === 'dead') { this.shake = .3; this.ring(ev.x, ev.y - 1.2, 3.4, '#ffd9a0', .6); this.burst(ev.x, ev.y - 1.2, 40, '#ffb45e', { v: 6, s: .4, life: .9, g: 3 }); } else if (ev.st === 'rise') this.burst(ev.x, ev.y, 14, '#8a7a6a', { kind: 'dust', a: -Math.PI / 2, fan: 2.4, v: 3, g: 6, s: .24, life: .7, w: 1 }); }
      else if (k === 'crumble') this.burst(x, y + .1, 8, '#c9a37e', { kind: 'dust', a: Math.PI / 2, fan: 1.4, v: 2, g: 9, s: .18, life: .7, w: .8 });
    }
    mark(x, y) { this.alerts = (this.alerts || []).filter(a => a.l > 0); this.alerts.push({ x, y, l: .7 }); }
    puff(x, y, C, soft) { this.burst(x, y - .5, soft ? 6 : 12, '#4a4066', { kind: 'dust', v: 1.6, s: .5, life: .8, g: -1.2 }); this.burst(x, y - .5, soft ? 8 : 22, C.main, { v: soft ? 2 : 4.4, s: .3, life: .8, g: 3 }); if (!soft) this.ring(x, y - .5, 1.2, C.light, .35); }

    // ---- camera ----
    look(view, me, dt) {
      const L = this.game.L, ts = this.ts, ins = view.insets || {}, it = ins.top || 0, ib = ins.bottom || 0, vw = this.w / ts, uh = max(4, (this.h - it - ib) / ts), c = this.cam;
      let gx = me ? me.x + (me.face || 1) * (vw < 16 ? 1 : 1.7) + clamp(me.vx || 0, -7, 7) * .16 : L.w / 2, gy = me ? me.y - uh * .06 - .6 : L.h / 2; gx = L.w <= vw ? L.w / 2 : clamp(gx, vw / 2, L.w - vw / 2); const low = L.h + (vw < 16 ? .8 : .35); gy = low <= uh ? low - uh / 2 : clamp(gy, uh / 2 - 1.5, low - uh / 2);
      if (!c.set) { c.x = gx; c.y = gy; c.set = true; } else { if (abs(gx - c.x) + abs(gy - c.y) > 7) c.ease = .5; c.ease = max(0, c.ease - dt); c.x = toward(c.x, gx, dt, c.ease > 0 ? .13 : .26); c.y = toward(c.y, gy, dt, c.ease > 0 ? .13 : me && me.ground ? .24 : .42); }
      let sx = 0, sy = 0; if (this.shake > 0) { this.shake -= dt; if (!view.calm) { sx = sin(this.clock * 90) * this.shake * .35; sy = cos(this.clock * 77) * this.shake * .3; } }
      this.ox = round(this.cw / 2 - (c.x + sx) * this.tp); this.oy = round((it + (this.h - it - ib) / 2) * this.dpr - (c.y + sy) * this.tp); this.x0 = -this.ox / this.tp; this.y0 = -this.oy / this.tp; this.x1 = this.x0 + this.cw / this.tp; this.y1 = this.y0 + this.ch / this.tp; this.drop = max(0, low - uh / 2 - c.y);
    }
    seen(x, y, r) { return x + r > this.x0 && x - r < this.x1 && y + r > this.y0 && y - r < this.y1; }
    tiles(g) { (g || this.g).setTransform(this.tp, 0, 0, this.tp, this.ox, this.oy); } css() { this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); }
    sx(x) { return (x * this.tp + this.ox) / this.dpr; } sy(y) { return (y * this.tp + this.oy) / this.dpr; }

    // ---- one frame ----
    frame(view, dt) {
      const game = view.game || this.game; if (!game) return; if (game !== this.game) this.setLevel(game); if (!art.ready) return;
      dt = clamp(dt || 0, 0, .1); const t = this.clock = view.t === undefined ? this.clock + dt : view.t, g = this.g, me = view.me || game.players[0] || null; this.me = me; this.meId = me ? me.id : null; this.calm = !!view.calm; this.still = this.calm ? 0 : 1;
      if (this.artAt !== art.ready) { this.artAt = art.ready; this.back = null; this.ground = new Ground(game, this.look_, this.tp); }
      this.look(view, me, dt); this.update(dt, t); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'medium';
      this.drawBack(); this.tiles(); this.drawThings(t); this.drawGround(); this.tiles(); this.drawFronts(t); this.drawMonsters(t, dt); this.drawPeople(t, dt);
      this.night(t); this.tiles(); this.drawBeams(t); this.drawGhosts(t); this.drawFogs(t); this.drawGlow(t, dt); this.drawParts(dt); this.drawAir(t); if (!view.title) this.drawWords(view, t, dt);
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    // Who holds light on this spot for me? {p} a friend, {b} a fire or mirror lantern, or null
    helper(x, y, kind) { const G = this.game, me = this.me; if (!me) return null; let b = null, bd = 1e9; for (const q of G.players) { if (q === me || q.dead > 0 || q.hood || kind && q.team !== kind - 1) continue; const r = q.flare > 0 ? BL.FLARE_R : BL.R, d = hypot(q.x - x, q.y - .5 - y); if (d <= r && d < bd) { bd = d; b = { x: q.x, y: q.y - .75, moon: q.team === 1 }; } } return b; }
    lit(x, y, kind) { return this.me ? this.game.lit(this.me, x, y, kind) : false; }
    update(dt, t) {
      const G = this.game, me = this.me, L = G.L;
      for (const u of this.runs) { const near = this.seen(u.c + .5, u.r + .5, 3); if (!near && !u.fresh) continue; const x = u.c + .5, y = u.r + .5, on = u.t === '%' ? !this.lit(x, y, 0) : this.lit(x, y, u.t === 's' ? 1 : u.t === 'm' ? 2 : 0); u.on = on; u.k = u.fresh ? +on : toward(u.k, on ? 1 : 0, dt, on ? .045 : .07); u.fresh = false; u.never = u.t === 's' && me && me.team === 0 || u.t === 'm' && me && me.team === 1; }
      for (const f of this.fog) { const on = this.lit(f.c + .5, f.r + .5, 0); f.k = f.fresh ? +on : toward(f.k, on ? 1 : 0, dt, .07); f.fresh = false; }
      for (const d of this.doors) d.o = toward(d.o, G.open[d.g] ? 1 : 0, dt, .1); for (const q of this.plates) { let on = 0; for (const p of G.players) if (!(p.dead > 0) && p.x > q.x0 - .25 && p.x < q.x1 + .25 && abs(p.y - q.y) < .15) on = 1; q.d = toward(q.d, on, dt, .05); }
      for (const c of this.caps) { let press = 1; for (const p of G.players) if (!(p.dead > 0) && abs(p.x - c.c - .5) < .75 && p.y > c.r && p.y <= c.r + 1.05) press = min(press, clamp(c.r + 1 - p.y + .12, .3, 1)); c.v += (1 - c.h) * 420 * dt - c.v * 9 * dt; c.h = clamp(c.h + c.v * dt, .3, 1.35); if (press < c.h) { c.h = press; if (c.v < 0) c.v = 0; } }
      for (const d of this.drafts) { d.k = toward(d.k, me && this.lit(d.c + .5, clamp(me.y - .5, d.r0 + .5, d.r1 - .5), 0) ? 1 : 0, dt, .12); }
      L.checks.forEach((c, i) => { this.ck[i] = toward(this.ck[i], i <= G.ck ? 1 : 0, dt, .2); }); L.braziers.forEach((b, i) => { this.burn[i] = toward(this.burn[i], G.br[i] !== undefined && G.t - G.br[i] < BL.BURN ? 1 : 0, dt, .1); }); (G.crystals || []).forEach((c, i) => { this.mirror[i] = toward(this.mirror[i], c.on ? 1 : 0, dt, .08); });
      L.movers.forEach((m, i) => { if (m.k === '=') this.mvk[i] = toward(this.mvk[i], this.lit(G.mv[i].x + m.w / 2, G.mv[i].y + .2, 0) ? 1 : 0, dt, .05); }); L.sparks.forEach((s, i) => { this.got[i] = toward(this.got[i], G.sp >> i & 1, dt, .1); });
      L.signs.forEach((s, i) => { this.signK[i] = toward(this.signK[i], me && abs(me.x - s.x) < 2.5 && abs(me.y - s.y) < 3.2 && !(me.dead > 0) ? 1 : 0, dt, .07); });
      let home = 0, n = 0; for (const p of G.players) if (p.awake !== false) { n++; if (p.home) home++; } this.homeN = home; this.homeOf = n; this.homeK = toward(this.homeK, n ? home / n : 0, dt, .2);
      for (const p of G.players) { const s = this.state(p), dx = p.x - s.x; if (p.dead > 0 && !(s.dead > 0) && t - s.puff > .3) { this.puff(s.x, s.y, BL.COLORS[this.slot(p)]); s.puff = t; } s.dead = p.dead; const vx = p.vx || 0; s.run += abs(vx) * dt * 1.75; s.up = p.ground || p.ride !== null && p.ride !== undefined ? 0 : s.up + dt; const r = G.radius(p); s.rad = p.dead > 0 ? 0 : toward(s.rad, r, dt, r > s.rad ? .06 : .05); s.hood = toward(s.hood, p.hood ? 1 : 0, dt, .07);
        s.sv += (-s.sw * 90 - s.sv * 5 - clamp(dx / max(dt, .008) - (s.lv || 0), -8, 8) * 9) * dt; s.lv = toward(s.lv || 0, dx / max(dt, .008), dt, .08); s.sw = clamp(s.sw + s.sv * dt, -.8, .8); s.x = p.x; s.y = p.y;
        if (p.flare > 0 && !this.calm && (s.ember += dt) > .04) { s.ember = 0; this.burst(p.x, p.y - .7, 1, BL.COLORS[this.slot(p)].light, { v: 3, s: .3, life: .6, g: -2, w: .5, h: .4 }); } }
      for (const id of this.P.keys()) if (!G.players.some(p => p.id === id)) this.P.delete(id);
      L.braziers.forEach((b, i) => { if (this.burn[i] > .3 && this.seen(b.x, b.y, 2) && Math.random() < dt * 14) this.add({ x: b.x + (Math.random() - .5) * .2, y: b.y - .95, vx: (Math.random() - .5) * .6, vy: -1.4 - Math.random(), g: -1, l: .7, life: .7, s: .12, col: '#ffb45e', kind: 'glow', r: 0 }); });
    }

    // ---- far away: sky, a dim wall or wood, then a nearer one ----
    paintBack() {
      const w = this.look_, u = this.tp, H = this.ch, sky = canvas(8, H), s = sky.getContext('2d'), q = s.createLinearGradient(0, 0, 0, H); q.addColorStop(0, w.sky[0]); q.addColorStop(1, w.sky[1]); s.fillStyle = q; s.fillRect(0, 0, 8, H); const layers = [];
      const mist = (g, c, W0, H0, a, col) => { g.globalCompositeOperation = 'source-atop'; const m = g.createLinearGradient(0, 0, 0, H0); m.addColorStop(0, rgba(col, a)); m.addColorStop(1, rgba(col, min(1, a + .25))); g.fillStyle = m; g.fillRect(0, 0, W0, H0); g.globalCompositeOperation = 'source-over'; };
      if (w.back === 'trees') for (const [f, k, a, n] of [[.12, .62, .74, 7], [.3, .95, .45, 6]]) { const W0 = ceil(u * 26 * k), c = canvas(W0, H), g = c.getContext('2d'), base = H * (f < .2 ? .74 : .92); for (let i = 0; i < n; i++) { const name = w.trees[(i * 2 + n) % w.trees.length], x = (i + .2 + hash(i, 5, n) * .6) / n * W0, z = u / 96 * k * (.8 + hash(i, 6, n) * .35); for (const o of [-W0, 0, W0]) art.put(g, name, x + o, base + hash(i, 7, n) * u * .5, z, hash(i, 8, n) < .5 ? 1 : -1); } g.fillStyle = w.far; const hill = i => base + u * .1 + sin(i / W0 * TAU * 2 + n) * u * .35 + sin(i / W0 * TAU * 5) * u * .12; g.beginPath(); g.moveTo(0, H); for (let i = 0; i <= W0; i += 8) g.lineTo(i, hill(i)); g.lineTo(W0, H); g.fill(); mist(g, c, W0, H, a, f < .2 ? w.sky[1] : w.far); layers.push({ c, f, W: W0 }); }
      else for (const [f, k, a] of [[.22, .92, .45]]) { const z = u / 96 * k, tw = 288 * z, n = w.walls.length, W0 = round(tw * n), c = canvas(W0, H), g = c.getContext('2d'), rows = ceil(H / tw) + 1; for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) { const m = 'back.' + (r % 2 ? 'wall' : w.walls[i]), ff = A.f[m]; if (ff) art.fill(g, r % 2 && hash(i, r, 2) < .4 ? 'back.wall_cracked' : m, i * tw, H - (r + 1) * tw + tw * .35, tw + 1, tw + 1); }
        for (let i = 0; i < n; i++) { const y = H - tw * (1 + 2 * (i % 2)) + tw * .85; if (i % 2 === 0) art.put(g, 'banner.' + floor(hash(i, 3, this.world) * 6), i * tw, y, z, 1); } stain(c, w.stone); mist(g, c, W0, H, a, w.far); layers.push({ c, f, W: W0 }); }
      // far things a little out of focus, so the level in front stands out
      for (const l of layers) { const o = l.c.getContext('2d'), b = haze(l.c, u > 60 ? 3 : 2); o.setTransform(1, 0, 0, 1, 0, 0); o.globalAlpha = 1; o.globalCompositeOperation = 'source-over'; o.imageSmoothingEnabled = true; o.clearRect(0, 0, l.W, H); o.drawImage(b, 0, 0, l.W, H); }
      this.back = { sky, layers, u };
    }
    drawBack() { if (!this.back) this.paintBack(); const g = this.g, B = this.back; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(B.sky, 0, 0, this.cw, this.ch); for (const l of B.layers) { const off = ((this.cam.x * this.tp * l.f) % l.W + l.W) % l.W, y = min(this.drop * this.tp * l.f, this.ch * .5); for (let x = -off; x < this.cw; x += l.W) g.drawImage(l.c, round(x), round(y) - (y ? 0 : 0)); if (y > 0 && this.look_.back === 'wall') for (let x = -off; x < this.cw; x += l.W) g.drawImage(l.c, round(x), round(y) - this.ch + 1); } }
    drawGround() { const g = this.g, tp = this.tp; g.setTransform(1, 0, 0, 1, 0, 0); const a = floor((this.x0 - 1) / N), b = floor((this.x1 + 1) / N), c = floor((this.y0 - 1) / N), d = floor((this.y1 + 3) / N); for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) { if (y * N > this.game.L.h + 2 || y < -1) continue; const k = this.ground.get(x, y); if (k) g.drawImage(k, x * N * tp + this.ox, y * N * tp + this.oy); }
      const deep = this.game.L.h; if (this.y1 > deep) { this.tiles(); g.fillStyle = '#0d0a18'; g.fillRect(this.x0, deep, this.x1 - this.x0, this.y1 - deep + 1); } }

    // ---- behind people: gates, posts, fires, prizes ----
    drawThings(t) {
      const g = this.g, G = this.game, L = G.L, K = 1 / 96; g.fillStyle = '#0d0a18';
      if (L.exit && this.seen(L.exit.x, L.exit.y - 1.5, 3)) { const e = L.exit, k = .35 + .65 * this.homeK; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .55 * k + .25; g.drawImage(glow('#ffd27a'), e.x - 2.2, e.y - 3.4, 4.4, 4.4); g.restore(); art.put(g, 'exit', e.x, e.y + .04, K); }
      L.checks.forEach((c, i) => { if (this.seen(c.x, c.y - 1, 2)) art.put(g, this.ck[i] > .5 ? 'post.on' : 'post.off', c.x, c.y + .04, K); });
      L.signs.forEach(s => { if (this.seen(s.x, s.y, 2)) { art.put(g, 'sign', s.x, s.y + .04, K); } });
      L.braziers.forEach((b, i) => { if (!this.seen(b.x, b.y - .5, 2)) return; const open = L.grid[b.y] && L.grid[b.y][floor(b.x)] !== '#'; art.put(g, 'fire.bowl', b.x, b.y + (open ? -.05 : .06), K, 1.05); });
      for (const q of this.plates) if (this.seen((q.x0 + q.x1) / 2, q.y, 3)) { const n = 'plate.' + q.g, f = A.f[n]; if (f) { const w = q.x1 - q.x0; for (let i = 0; i < w; i++) art.fill(g, n, q.x0 + i + .02, q.y - .33 + q.d * .16, .96, .44 - q.d * .16); } }
      for (const s of this.spikes) if (this.seen(s.c + .5, s.r + .5, 1.2)) { if (s.t === '^') art.put(g, 'spikes', s.c + .5, s.r + 1.1, K, 1.03); else if (s.t === 'v') art.put(g, 'spikes', s.c + .5, s.r - .1, K, 1.03, -1.03); else { const k = G.spike ? G.spike(s.c, s.r) : 1; g.save(); g.beginPath(); g.rect(s.c, s.r - .5, 1, 1.42); g.clip(); art.put(g, 'clock', s.c + .5, s.r + 1.1 + (1 - k) * .5, K, 1.03); g.restore(); } }
      for (const c of this.caps) if (this.seen(c.c + .5, c.r + .5, 1.5)) art.put(g, 'bounce', c.c + .5, c.r + 1.04, K, 1.03 + (1 - c.h) * .35, 1.12 * c.h);
      (L.monsters || []).forEach((m, i) => { if (m.k !== 'climb') return; const a = m.y - 1 + min(0, m.dy) - .6, b = m.y + max(0, m.dy) + .2; for (let y = max(a, this.y0 - 1); y < min(b, this.y1); y += .27) art.put(g, 'chain', m.x, y, K, .8); });
      for (const d of this.drafts) if (this.seen(d.c + .5, (d.r0 + d.r1) / 2, d.r1 - d.r0)) { let r = d.r1; art.put(g, 'grate', d.c + .5, r + .1, K, 1); }
    }
    // ---- in front of the stone: ledges that hold, movers, gates ----
    drawFronts(t) {
      const g = this.g, G = this.game, L = G.L, K = 1 / 96;
      for (const u of this.runs) if (u.k > .03 && !u.never && this.seen(u.c + .5, u.r, 1.2)) { let y = u.r + .06, a = u.k; if (u.t === '-' && G.brittle && this.me) { const q = G.brittle(this.me, u.c, u.r); if (q > 0) { y += q > .98 ? 0 : sin(t * 60) * .03 * q; a *= q >= 1 ? 0 : 1 - q * .4; } } g.globalAlpha = a; this.ledge(u, y); } g.globalAlpha = 1;
      L.movers.forEach((m, i) => { const v = G.mv[i]; if (!this.seen(v.x + m.w / 2, v.y, m.w + 1)) return; const glowy = m.k === '='; if (glowy) g.globalAlpha = this.mvk[i]; for (const e of [.18, m.w - .18]) for (let y = v.y - .3; y > max(v.y - 9, this.y0 - 1); y -= .27) { if (y < m.y + min(0, m.dy) - 4) break; } for (let q = 0; q < m.w; q++) art.fill(g, glowy ? 'ledge.plankglow' : 'ledge.plank', v.x + q, v.y - .1, 1, .44); g.globalAlpha = 1; });
      for (const d of this.doors) if (this.seen(d.c + d.w / 2, d.r + d.h / 2, max(d.w, d.h))) this.door(d);
      (G.crystals || []).forEach((c, i) => { if (this.seen(c.x, c.y - .5, 1.5)) { const n = this.mirror[i] > .5 ? 'mirror.on' : 'mirror.off', f = A.f[n]; if (f) { g.save(); g.translate(c.x, c.y - 1); g.rotate(sin(t * 1.4 + i) * .05 * this.still); art.fill(g, n, -f[3] / 192, -.02, f[3] / 96, f[4] / 96); g.restore(); } } });
      L.sparks.forEach((s, i) => { const k = this.got[i]; if (k > .96 || !this.seen(s.x, s.y - .5, 1)) return; const q = floor(t * 7 * this.still + i * 2) % 12, n = q > 6 ? 12 - q : q; g.globalAlpha = 1 - k; art.put(g, 'coin.' + min(5, n), s.x, s.y - .5 + sin(t * 2.4 + i) * .06 * this.still - k, K, 1.05); g.globalAlpha = 1; });
    }
    ledge(u, y) { const g = this.g, n = { '=': 'glow', s: 'sun', m: 'moon', '%': 'shade', '-': 'brittle' }[u.t]; art.fill(g, 'ledge.' + n, u.c + .01, y - .16, .98, u.t === '-' ? .4 : .46); if (u.t === 's' || u.t === 'm') art.sign(g, u.t === 's' ? 'sun' : 'moon', u.c + .5, y + .17, .22, u.t === 's' ? '#ffe9b0' : '#e2f3ff'); }
    door(d) { // bars that slide up into the stone; the shield on them matches the shield over the plate
      const g = this.g, o = smooth(d.o), up = o * (d.h - .28); g.save(); g.beginPath(); g.rect(d.c - .3, d.r - .02, d.w + .6, d.h + .1); g.clip();
      for (let c = 0; c < d.w; c++) { const x = d.c + c; for (let y = d.h - .62; y > -.65; y -= .645) art.fill(g, 'gate.' + d.g, x, d.r + y - up, 1, .65); art.fill(g, 'gatefoot.' + d.g, x, d.r + d.h - .16 - up, 1, .2); } g.restore();
      const m = clamp(d.r + d.h / 2 - up, d.r + .1, d.r + d.h), y = o > .5 ? d.r + .32 : m; g.globalAlpha = 1 - o * .15; art.put(g, 'shield.' + d.g, d.c + d.w / 2, y, 1 / 96, 1.15); g.globalAlpha = 1;
    }

    // ---- those with arms and legs ----
    drawMonsters(t, dt) { const G = this.game; (G.mon || []).forEach((m, i) => { if (m.st === 'dead' && m.t > 1.6) return; const s = this.mon[i] || (this.mon[i] = { run: 0, x: m.x, y: m.y, lit: 0 }); s.run += (abs(m.x - s.x) + (m.k === 'climb' ? abs(m.y - (s.y || m.y)) : 0)) * (m.k === 'boss' ? .55 : m.k === 'crawl' ? 1.1 : .9); s.x = m.x; s.y = m.y; s.lit = toward(s.lit, this.lit(m.x, m.y - .4, 0) ? 1 : 0, dt, .08); if (this.seen(m.x, m.y - .6, 2.6)) this.monster(m, i, s, t, 1); }); }
    pose(m, i, s, t) {
      const k = m.k === 'walk' && i % 2 ? 'walk2' : m.k, loop = (n, f) => floor(((f % 1) + 1) % 1 * n), once = (n, d) => min(n - 1, floor(m.t / d * n)); let a = m.st, f = 0;
      if (a === 'chase' || a === 'walk') { if (a === 'chase' && (m.k === 'walk')) f = loop(8, s.run); else { a = 'walk'; f = loop(m.k === 'crawl' ? 10 : 8, s.run); } if (m.k === 'climb') { a = 'walk'; f = loop(8, s.run * 1.2); } }
      else if (a === 'idle' || a === 'back') { a = 'idle'; f = loop(m.k === 'crawl' || m.k === 'climb' ? 4 : 6, t * .8 * this.still + i * .3); } else if (a === 'spot') { a = m.k === 'walk' ? 'spot' : m.k === 'boss' ? 'idle' : 'wind'; f = m.k === 'walk' ? once(2, .25) : 0; } else if (a === 'wind') f = once(m.k === 'boss' ? 3 : 2, .4); else if (a === 'lunge') f = m.k === 'walk' ? once(3, .4) : once(2, .4); else if (a === 'slam') f = once(3, .35); else if (a === 'cast') f = loop(6, m.t); else if (a === 'hit') f = once(3, 1); else if (a === 'dead') f = m.k === 'boss' ? once(5, 1.2) : 0; else if (a === 'rise') { if (m.k === 'climb') a = 'idle'; else f = m.k === 'boss' ? once(5, 1.3) : once(4, 1); } else if (a === 'cower') f = floor(t * 9 * this.still) % 2;
      let n = `${k}.${a}.${f}`; if (!A.f[n]) n = `${k}.idle.0`; return n;
    }
    monster(m, i, s, t, a) {
      const g = this.g, n = this.pose(m, i, s, t), sc = m.k === 'boss' ? 1.12 : m.k === 'crawl' ? 1.02 : .95; g.globalAlpha = a * (m.st === 'dead' ? clamp(1.6 - m.t, 0, 1) : 1); if (a === 1 && !m.up && m.k !== 'climb') this.shadow(m.x, m.y, m.k === 'boss' ? 1.1 : .5);
      const shake = m.st === 'wind' ? sin(t * 70) * .025 * this.still : 0; art.put(g, n, m.x + shake, m.y + (m.up ? -.02 : .06) + (m.k === 'climb' ? .5 : 0), 1 / 96, (m.face < 0 ? -1 : 1) * sc, (m.up ? -1 : 1) * sc); g.globalAlpha = 1; return n;
    }
    shadow(x, y, r) { const g = this.g; g.fillStyle = 'rgba(8,6,20,.38)'; g.beginPath(); g.ellipse(x, y + .02, r, r * .2, 0, 0, TAU); g.fill(); }
    hero(p, s, t) {
      const w = this.slot(p), n = (a, c, f) => `${w}.${a}.${((floor(f) % c) + c) % c}`, sp = abs(p.vx || 0), age = t - s.at;
      if (p.awake === false) return n('sit', 2, t * .8); if (s.act === 'cheer' && age < 3) return n('cheer', 6, age * 8); if (s.act === 'flare' && age < .5) return n('flare', 4, min(3, age * 10));
      if (s.up > .05) return (p.vy || 0) < 0 ? `${w}.up.${p.vy < -6 ? 0 : 1}` : `${w}.down.${p.vy > 5 ? 1 : 0}`; if (sp > .8) return n('run', 10, s.run * 3.1); if (p.hood) return n('hide', 2, t * 1.5 * this.still); if (s.act === 'land' && age < .14) return n('land', 2, age * 14); return n('idle', 8, t * 4 * this.still + s.seed * 3);
    }
    drawPeople(t) {
      const g = this.g, G = this.game, K = 1 / 96 * 1.03, list = G.players.slice().sort((a, b) => (a === this.me) - (b === this.me));
      for (const p of list) { if (p.dead > 0 || !this.seen(p.x, p.y - .6, 1.6)) continue; const s = this.state(p), n = this.hero(p, s, t), f = A.f[n], d = p.face < 0 ? -1 : 1; if (!f) continue; const born = 1, up = s.up > .04;
        if (!up) this.shadow(p.x, p.y, .34); art.put(g, n, p.x, p.y + .06, K, d * born); s.hx = p.x + (f[7] * K + (p.awake === false ? 0 : .1)) * d; s.hy = p.y + .06 + f[8] * K;
        if (p.awake !== false || true) { g.save(); g.translate(s.hx, s.hy); g.rotate(clamp(s.sw * .5, -.7, .7)); art.put(g, 'lantern.' + (p.hood || p.awake === false ? 'off' : p.team ? 'moon' : 'sun'), 0, 0, K, .86); g.restore(); } }
    }

    // ---- night, and light cut out of it ----
    lights(t) { const G = this.game, L = G.L, out = [], fl = (p, a) => 1 + (sin(t * 11 + p) * .5 + sin(t * 17.3 + p * 2) * .3 + sin(t * 5.1 + p) * .4) * a * this.still; for (const p of G.players) { const s = this.state(p); if (s.rad > .1) out.push([p.x, p.y - .5, s.rad, p.team ? 'moon' : 'sun', 1, s.seed * 5, fl(s.seed * 9, .012)]); if (p.hood && !(p.dead > 0)) out.push([p.x, p.y - .5, 1, 'moon', .35, 0, 1]); }
      L.braziers.forEach((b, i) => { if (this.burn[i] > .02) { const left = BL.BURN - (G.t - G.br[i]); out.push([b.x, b.y - .5, BL.BURN_R * this.burn[i] * (left < 1.5 ? .97 + sin(t * 22) * .03 * this.still : 1), 'fire', this.burn[i], i, fl(i * 3, .025)]); } }); (G.crystals || []).forEach((c, i) => { if (this.mirror[i] > .02) out.push([c.x, c.y - .5, (BL.CRYSTAL_R || 3) * this.mirror[i], 'teal', this.mirror[i], i, 1]); });
      return out; }
    night(t) {
      const c = this.lm, g = c.getContext('2d'), w = this.look_, sx = c.width / this.cw, u = this.tp * sx, ox = this.ox * sx, oy = this.oy * sx, L = this.game.L, n = w.night; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = `rgb(${n[0]},${n[1]},${n[2]})`; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'lighten'; const li = this.lamps = this.lights(t);
      const ball = (x, y, r, col, a) => { if (!this.seen(x, y, r)) return; g.globalAlpha = a; g.drawImage(glow(col), (x - r) * u + ox, (y - r) * u + oy, r * 2 * u, r * 2 * u); };
      L.checks.forEach((q, i) => { if (this.ck[i] > .05) ball(q.x - .3, q.y - 1.1, 2.4, '#ffdf9a', this.ck[i]); }); if (L.exit) ball(L.exit.x, L.exit.y - 1.2, 3 + this.homeK, '#ffd690', .75 + this.homeK * .25); for (const q of this.plates) ball((q.x0 + q.x1) / 2, q.y - .2, 1.3, DOOR[q.g], .7); for (const d of this.doors) ball(d.c + d.w / 2, d.r + d.h / 2, 1.5, DOOR[d.g], .7); L.sparks.forEach((q, i) => { if (!(this.game.sp >> i & 1)) ball(q.x, q.y - .5, 1.1, '#ffd257', .8); }); for (const q of this.game.waves || []) ball(q.x, q.y - .2, 1.2, '#ff7a4a', 1);
      for (const [x, y, r, k, a, turn, f] of li) { if (!this.seen(x, y, r * RIM)) continue; const R = r * RIM * f; for (const [dir, al] of [[1, 1], [-1.4, .8]]) { g.save(); g.globalAlpha = a * al; g.translate(x * u + ox, y * u + oy); g.rotate(turn + t * .05 * dir * this.still); g.drawImage(pool(k), -R * u, -R * u, R * 2 * u, R * 2 * u); g.restore(); } }
      const h = this.mist.getContext('2d'), z = this.mist.width / c.width; h.setTransform(1, 0, 0, 1, 0, 0); h.globalCompositeOperation = 'source-over'; h.globalAlpha = 1; h.fillStyle = '#000'; h.fillRect(0, 0, this.mist.width, this.mist.height); h.globalCompositeOperation = 'lighten'; // brightest wins, so eight friends in a heap never burn it white
      for (const [x, y, r, k, a, turn, f] of li) { if (a < .5 || !this.seen(x, y, r * RIM)) continue; const R = r * RIM * f * u * z; h.save(); h.globalAlpha = a; h.translate((x * u + ox) * z, (y * u + oy) * z); h.rotate(turn - t * .04 * this.still); h.drawImage(pool(k), -R, -R, R * 2, R * 2); h.restore(); }
      const m = this.g; m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'multiply'; m.globalAlpha = 1; m.drawImage(c, 0, 0, this.cw, this.ch); m.globalCompositeOperation = 'source-over';
    }
    // From the lantern that holds it to every ledge it holds: this is what a friend's light does.
    drawBeams(t) {
      const g = this.g; if (!this.me) return; g.globalCompositeOperation = 'lighter'; let n = 0;
g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = .2; g.drawImage(this.mist, 0, 0, this.cw, this.ch); g.globalAlpha = 1; this.tiles(); // the lit mist
      for (const u of this.runs) { if (u.t === '%' || u.never || u.k < .05 || n > 26 || !this.seen(u.c + .5, u.r, 2)) continue; const x = u.c + .5, y = u.r + .05, h = this.helper(x, u.r + .5, u.t === 's' ? 1 : u.t === 'm' ? 2 : 0); if (!h) continue; n++; const col = u.t === 's' ? '#ffb347' : u.t === 'm' ? '#7fc0ff' : h.moon ? '#a9d8ff' : '#ffd98a', q = g.createLinearGradient(h.x, h.y, x, y); q.addColorStop(0, rgba(col, .3)); q.addColorStop(1, rgba(col, .05)); g.globalAlpha = u.k * (.8 + sin(t * 3 + u.c) * .15 * this.still); g.fillStyle = q; g.beginPath(); g.moveTo(h.x, h.y); g.lineTo(u.c + .06, y); g.lineTo(u.c + .94, y); g.closePath(); g.fill(); g.globalAlpha = u.k * .55; g.drawImage(glow(col), u.c - .25, y - .55, 1.5, 1.1); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    drawGhosts(t) { // what could be there, and what hurts: seen even in the dark
      const g = this.g, G = this.game;
      for (const u of this.runs) { if (!this.seen(u.c + .5, u.r, 1.2)) continue; const y = u.r + .06; if (u.never) { g.globalAlpha = .3 + .12 * u.k; this.ledge(u, y); g.globalAlpha = .9; art.sign(g, 'lock', u.c + .5, y + .16, .3, '#f3e6ff'); continue; } const a = 1 - u.k, q = u.t === '-' && G.brittle ? G.brittle(this.me, u.c, u.r) : 0; if (a > .03 || q >= 1) { g.globalAlpha = (q >= 1 ? .2 : .36 * a) * (u.t === '%' ? .8 : 1); this.ledge(u, y); if (q < 1) { g.globalAlpha = .55 * a; g.strokeStyle = u.t === '%' ? '#b79be6' : u.t === 's' ? '#ffb765' : u.t === 'm' ? '#8fcaff' : '#ffe3a0'; g.lineWidth = .035; g.setLineDash([.1, .1]); g.strokeRect(u.c + .05, y - .13, .9, .4); g.setLineDash([]); } } } g.globalAlpha = 1;
      G.L.movers.forEach((m, i) => { if (m.k === '=' && this.mvk[i] < .97) { const v = G.mv[i]; g.globalAlpha = .4 * (1 - this.mvk[i]); for (let q = 0; q < m.w; q++) art.fill(g, 'ledge.plankglow', v.x + q, v.y - .1, 1, .44); g.globalAlpha = 1; } });
      for (const s of this.spikes) if (this.seen(s.c + .5, s.r + .5, 1.2)) { g.globalAlpha = .3; const k = s.t === '!' && G.spike ? G.spike(s.c, s.r) : 1; if (s.t === '!') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = k * .55; g.drawImage(glow('#ff5a3a'), s.c - .1, s.r + .2, 1.2, 1); g.globalCompositeOperation = 'source-over'; } else art.put(g, 'spikes', s.c + .5, s.t === 'v' ? s.r - .1 : s.r + 1.1, 1 / 96, 1.03, s.t === 'v' ? -1.03 : 1.03); } g.globalAlpha = 1;
      (G.mon || []).forEach((m, i) => { if (m.st === 'dead' || !this.mon[i] || !this.seen(m.x, m.y, 2.5)) return; const s = this.mon[i], hot = m.st === 'chase' || m.st === 'wind' || m.st === 'lunge' || m.st === 'spot'; const n = this.monster(m, i, s, t, .34 * (1 - s.lit)), f = A.f[n]; if (!f || f[7] === undefined) return; const sc = (m.k === 'boss' ? 1.12 : m.k === 'crawl' ? 1.02 : .95) / 96, x = m.x + f[7] * sc * (m.face < 0 ? -1 : 1), y = m.y + (m.up ? -f[8] * sc : f[8] * sc + .06) + (m.k === 'climb' ? .5 : 0), r = (m.k === 'boss' ? .6 : .26) * (hot ? 1.5 : 1); g.globalCompositeOperation = 'lighter'; g.globalAlpha = (hot ? 1 : .6) * (1 - s.lit * .7); g.drawImage(glow(hot ? '#ff4a2a' : '#ff9a3a'), x - r, y - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; });
      for (const w of G.waves || []) { g.globalAlpha = 1; for (let i = 0; i < 4; i++) art.put(g, 'p.rubble', w.x - w.dir * i * .28, w.y + .05, 1 / 96, .26 - i * .04, (.32 - i * .05) * (1 + sin(t * 20 + i) * .2)); }
      for (const a of this.alerts || []) { if (a.l <= 0) continue; a.l -= 1 / 60; g.globalAlpha = min(1, a.l * 3); g.textAlign = 'center'; g.fillStyle = '#ff5b4a'; g.strokeStyle = 'rgba(20,8,20,.7)'; const y = a.y - (.7 - a.l) * .4; g.save(); g.translate(a.x, y); g.scale(.02, .02); g.font = `800 44px ${FONT}`; g.lineWidth = 8; g.strokeText('!', 0, 0); g.fillText('!', 0, 0); g.restore(); g.textAlign = 'left'; g.globalAlpha = 1; }
    }
    drawFogs(t) { // a block of night: a dark crate with smoke pouring off it, gone while a friend's light is on it
      const g = this.g; for (const f of this.fog) { if (!this.seen(f.c + .5, f.r + .5, 1.3)) continue; const a = 1 - f.k; if (a > .02) { g.globalAlpha = a * .92; art.fill(g, 'fog.' + f.v, f.c - .02, f.r - .02, 1.04, 1.04); } else { g.globalAlpha = .16; art.fill(g, 'fog.' + f.v, f.c, f.r, 1, 1); } }
      const im = glow('#7a62b8'); for (const f of this.fog) { const a = 1 - f.k; if (a < .05 || !this.seen(f.c + .5, f.r + .5, 1.6)) continue; for (let i = 0; i < 3; i++) { const v = (t * .28 * this.still + hash(f.c, f.r, i)) % 1; g.globalAlpha = a * (1 - v) * .5 * min(1, v * 5); const r = .35 + v * .5; g.drawImage(im, f.c + .5 + sin(t + f.p + i * 2) * .3 - r, f.r + .5 - v * .7 - r, r * 2, r * 2); } } g.globalAlpha = 1; }
    drawGlow(t, dt) {
      const g = this.g, G = this.game, L = G.L, K = 1 / 96; g.globalCompositeOperation = 'lighter';
      for (const p of G.players) { const s = this.P.get(p.id); if (!s || p.dead > 0 || p.hood || p.awake === false || s.hx === undefined || !this.seen(p.x, p.y, 2)) continue; const c = BL.COLORS[this.slot(p)], b = 1 + sin(t * 13 + s.seed * 7) * .06 * this.still, r = (p.flare > 0 ? 1.5 : .6) * b, y = s.hy + .16; g.globalAlpha = p.flare > 0 ? .9 : .6; g.drawImage(glow(c.main), s.hx - r, y - r, r * 2, r * 2); g.globalAlpha = .55; g.drawImage(glow('#fff6dc'), s.hx - r * .22, y - r * .22, r * .44, r * .44); }
      // embers drifting along the edge of each light: the reach, without drawing a line
      if (this.lamps) for (const [x, y, r, k, a] of this.lamps) if (a > .5) { const col = glow(k === 'moon' ? '#bfe2ff' : k === 'teal' ? '#9dffe6' : '#ffdc96'), n = round(r * 5); for (let i = 0; i < n; i++) { const h = hash(i, 3, 5), z = i / n * TAU + t * (.1 + h * .1) * this.still, q = r + sin(t * (.6 + h) + i * 2) * .07 * this.still, tw = .35 + .4 * sin(t * (1.5 + h * 2) + i * 1.7); if (tw < .05) continue; g.globalAlpha = tw * a * .8; const u = .07 + h * .07; g.drawImage(col, x + cos(z) * q - u, y + sin(z) * q - u, u * 2, u * 2); } }
      L.braziers.forEach((b, i) => { const k = this.burn[i]; if (k < .03 || !this.seen(b.x, b.y - 1, 2)) return; const left = clamp((BL.BURN - (G.t - G.br[i])) / BL.BURN, 0, 1); for (let j = 0; j < 7; j++) { const v = (t * 1.5 * (this.calm ? .3 : 1) + hash(i, j, 2)) % 1, r = (.34 - v * .24) * (.7 + left * .5) * k, c = v < .35 ? '#fff0b0' : v < .7 ? '#ffa23c' : '#ff5a24'; g.globalAlpha = (1 - v) * .9 * k; g.drawImage(glow(c), b.x + sin(t * 7 + j * 2) * .07 * this.still + (hash(j, i, 1) - .5) * .16 - r, b.y - .92 - v * .62 - r, r * 2, r * 2); } });
      L.checks.forEach((c, i) => { if (this.ck[i] > .1 && this.seen(c.x, c.y, 2)) { g.globalAlpha = this.ck[i] * .8; g.drawImage(glow('#ffcf70'), c.x - 1.05, c.y - 1.75, 1.4, 1.4); } });
      (G.crystals || []).forEach((c, i) => { if (this.mirror[i] > .05) { g.globalAlpha = this.mirror[i] * .9; g.drawImage(glow('#7dffe0'), c.x - .6, c.y - 1, 1.2, 1.2); } });
      for (const u of this.runs) if (u.k > .5 && !u.never && u.t !== '%' && u.t !== '-' && this.seen(u.c + .5, u.r, 1)) { const v = (t * .5 * this.still + hash(u.c, u.r, 1)) % 1; g.globalAlpha = (1 - v) * .7 * u.k; const x = u.c + .1 + hash(u.c, u.r, floor(t * .5 + hash(u.c, u.r, 1))) * .8; g.drawImage(glow(u.t === 'm' ? '#a8d6ff' : '#ffe09a'), x - .07, u.r - v * .7 - .07, .14, .14); }
      for (const d of this.drafts) if (this.seen(d.c + .5, (d.r0 + d.r1) / 2, d.r1 - d.r0)) { const h = d.r1 - d.r0; g.strokeStyle = '#bff3ff'; g.lineWidth = .05; g.lineCap = 'round'; for (let i = 0; i < h * 2; i++) { const v = (t * (.25 + d.k * 1.1) * this.still + hash(d.c, i, 4)) % 1, y = d.r1 - v * h, x = d.c + .12 + hash(d.c, i, 5) * .76; g.globalAlpha = (.12 + d.k * .6) * sin(v * Math.PI); g.beginPath(); g.moveTo(x, y); g.lineTo(x + sin(v * 9 + i) * .05, y - .35 - d.k * .4); g.stroke(); } }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      // over each plate: the shield of its gate, and how many feet it still wants
      for (const q of this.plates) if (this.seen((q.x0 + q.x1) / 2, q.y - 1, 2)) { const x = (q.x0 + q.x1) / 2, y = q.y - 1.72 + sin(t * 2 + q.x0) * .05 * this.still, open = G.open[q.g]; g.globalAlpha = open ? .5 : .95; art.put(g, 'shield.' + q.g, x, y, K, .72); g.globalAlpha = 1; if (!open || G.need[q.g] > 1) this.count(x, y + .52, G.count[q.g] + '/' + G.need[q.g], DOOR[q.g]); }
      if (L.exit && this.homeOf > 1 && this.homeN > 0 && this.seen(L.exit.x, L.exit.y, 4)) this.count(L.exit.x, L.exit.y - 3.5, this.homeN + '/' + this.homeOf, '#ffe08a', 1.5);
      const b = G.L.boss, m = b && G.mon[b.i]; if (m && m.st !== 'dead' && m.t > 0 && this.seen(m.x, m.y, 3)) for (let i = 0; i < b.hp; i++) art.sign(g, 'skull', m.x + (i - (b.hp - 1) / 2) * .5, m.y - 3.35, .42, i < b.hp - G.hits ? '#ff6a5a' : '#4a3a4c');
    }
    count(x, y, text, col, k) { const g = this.g; g.save(); g.translate(x, y); g.scale(.01 * (k || 1), .01 * (k || 1)); g.font = `800 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(text).width + 30; g.fillStyle = '#0b0b0c'; round_(g, -w / 2 - 3, -24, w + 6, 51, 24); g.fill(); g.fillStyle = '#fffdf6'; round_(g, -w / 2, -21, w, 42, 21); g.fill(); g.fillStyle = '#0b0b0c'; g.fillText(text, 0, 2); g.restore(); }
    drawParts(dt) {
      const g = this.g, P = this.parts; for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.l -= dt; if (p.l <= 0) { P[i] = P[P.length - 1]; P.pop(); continue; } p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 1.6; }
      const dust = P.filter(p => p.kind === 'dust'); for (const p of dust) { const k = p.l / p.life, r = p.s * (1.5 - k * .6); g.globalAlpha = k * .5; g.drawImage(glow(p.col), p.x - r, p.y - r, r * 2, r * 2); }
      g.globalCompositeOperation = 'lighter'; for (const p of P) if (p.kind !== 'dust') { const k = p.l / p.life, r = p.s * (.4 + k * .8), im = art.tint('fx.dot', p.col); g.globalAlpha = min(1, k * 1.5); g.drawImage(glow(p.col), p.x - r, p.y - r, r * 2, r * 2); if (im && p.s > .22) g.drawImage(im, p.x - r * .7, p.y - r * .7, r * 1.4, r * 1.4); }
      for (let i = this.rings.length - 1; i >= 0; i--) { const q = this.rings[i]; q.l -= dt; if (q.l <= 0) { this.rings.splice(i, 1); continue; } const k = 1 - q.l / q.life, r = q.r * (1 - Math.pow(1 - k, 3)); g.globalAlpha = (1 - k) * .8; g.strokeStyle = q.col; g.lineWidth = .14 * (1 - k) + .02; g.beginPath(); g.arc(q.x, q.y, r, 0, TAU); g.stroke(); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    drawAir(t) { const g = this.g; this.css(); g.globalCompositeOperation = 'lighter'; const im = glow(this.look_.back === 'trees' ? '#d8ffb0' : '#ffe2b0'); for (const m of this.motes) { const a = max(0, sin(t * (.5 + m.v) * this.still + m.p)); if (a < .05) continue; const x = ((m.x * this.w - this.cam.x * this.ts * (.3 + m.v * .5) + sin(t * .4 + m.p) * 20) % this.w + this.w) % this.w, y = ((m.y * this.h - this.cam.y * this.ts * .3 + sin(t * .5 + m.p * 2) * 14) % this.h + this.h) % this.h, r = 3 * m.s; g.globalAlpha = a * .5; g.drawImage(im, x - r, y - r, r * 2, r * 2); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }

    // ---- words ----
    label(key, make) { let c = this.labels.get(key); if (!c) { if (this.labels.size > 60) this.labels.clear(); c = make(); this.labels.set(key, c); } return c; }
    tag(text, slot) { return this.label('n' + slot + text, () => { const d = this.dpr, c = canvas(10, 10), g = c.getContext('2d'), f = `800 ${12.5 * d}px ${FONT}`; g.font = f; c.width = ceil(min(130 * d, g.measureText(text).width) + 26 * d); c.height = ceil(21 * d); g.font = f; g.fillStyle = '#0b0b0c'; round_(g, 0, 0, c.width, c.height, c.height / 2); g.fill(); g.fillStyle = '#fffdf6'; round_(g, 1.75 * d, 1.75 * d, c.width - 3.5 * d, c.height - 3.5 * d, c.height / 2 - 1.75 * d); g.fill(); g.fillStyle = slot % 2 ? '#2e8bff' : '#ff9d1f'; g.beginPath(); g.arc(10 * d, c.height / 2, 3 * d, 0, TAU); g.fill(); g.textBaseline = 'middle'; g.fillStyle = '#0b0b0c'; g.fillText(text, 17 * d, c.height * .52); return { c, w: c.width / d, h: c.height / d }; }); }
    paper(text, size, maxW) { // words on paper
      return this.label('b' + size + maxW + text, () => { const d = this.dpr, c = canvas(10, 10), g = c.getContext('2d'), f = `700 ${size * d}px ${FONT}`; g.font = f; const lines = []; let cur = ''; for (const w of String(text).split(/\s+/)) { const n = cur ? cur + ' ' + w : w; if (cur && g.measureText(n).width > maxW * d) { lines.push(cur); cur = w; } else cur = n; } if (cur) lines.push(cur); const w = max(...lines.map(l => g.measureText(l).width), 14 * d), lh = size * 1.34 * d, px = size * 1.1 * d, py = size * .75 * d; c.width = ceil(w + px * 2); c.height = ceil(lh * lines.length + py * 2); g.font = f; const r = min(c.height / 2, 16 * d); g.fillStyle = '#0b0b0c'; round_(g, 0, 0, c.width, c.height, r); g.fill(); g.fillStyle = '#fffdf6'; round_(g, 2.5 * d, 2.5 * d, c.width - 5 * d, c.height - 7 * d, r - 2.5 * d); g.fill(); g.fillStyle = '#0b0b0c'; g.textBaseline = 'middle'; g.textAlign = 'center'; lines.forEach((l, i) => g.fillText(l, c.width / 2, py + lh * (i + .53))); return { c, w: c.width / d, h: c.height / d }; }); }
    drawWords(view, t) {
      const g = this.g, G = this.game, Wd = this.w, H = this.h, ins = view.insets || {}, it = ins.top || 0, ib = ins.bottom || 0, me = this.me, ts = this.ts; this.css(); const pad = 26, tags = [];
      for (const p of G.players) { const slot = this.slot(p), C = BL.COLORS[slot], x = this.sx(p.x), y = this.sy(p.y); const off = x < -4 || x > Wd + 4 || y - ts * .5 < it - 6 || y - ts * .5 > H - ib + ts * .6;
        if (off && p !== me) { const cx = Wd / 2, cy = it + (H - it - ib) / 2, dx = x - cx, dy = y - ts * .5 - cy, k = min((Wd / 2 - pad) / max(1, abs(dx)), ((H - it - ib) / 2 - pad) / max(1, abs(dy))), ax = cx + dx * k, ay = cy + dy * k, a = Math.atan2(dy, dx); g.save(); g.translate(ax, ay); g.globalAlpha = p.awake === false || p.dead > 0 ? .55 : 1; g.drawImage(glow(C.main), -26, -26, 52, 52); g.save(); g.rotate(a); art.sign(g, 'play', 21, 0, 16, C.light); g.restore(); art.put(g, `${slot}.idle.0`, 0, 17, 36 / 130, 1); g.restore(); continue; }
        if (off || p.dead > 0) continue; let up = y - ts * (slot % 8 === 3 || slot % 8 === 6 ? 1.62 : 1.34); const em = view.emotes && view.emotes.get && view.emotes.get(p.id);
        if (p === me) { const b = sin(t * 4) * 2 * this.still; g.save(); g.translate(x, up - 6 + b); g.rotate(Math.PI / 2); art.sign(g, 'play', 0, 0, 15, '#140e22'); art.sign(g, 'play', 0, 0, 11, C.light); g.restore(); up -= 14; }
        else if (p.name) { const n = this.tag(String(p.name).slice(0, 14), slot); for (let i = 0; i < 4; i++) { const hit = tags.find(q => abs(q.x - x) < (q.w + n.w) / 2 && abs(q.y - up) < n.h); if (!hit) break; up = hit.y - n.h - 1; } tags.push({ x, y: up, w: n.w }); g.globalAlpha = p.awake === false ? .6 : 1; g.drawImage(n.c, round(x - n.w / 2), round(up - n.h), n.w, n.h); g.globalAlpha = 1; up -= n.h + 2; }
        if (em && em.until > t) { const n = this.paper(em.text, 15, 150), k = smooth(min(1, (em.until - t) * 5)); g.globalAlpha = k; g.drawImage(n.c, clamp(x - n.w / 2, 4, Wd - n.w - 4), max(it + 2, up - n.h - 2), n.w, n.h); g.globalAlpha = 1; } }
      G.L.signs.forEach((s, i) => { const k = this.signK[i]; if (k < .03 || !s.text) return; const n = this.paper(s.text, Wd < 500 ? 15 : 16, min(Wd < 500 ? 250 : 300, Wd - 80)), x = this.sx(s.x), y = this.sy(s.y - 1.55); g.save(); g.globalAlpha = k; g.translate(x, y); g.scale(.85 + .15 * k, .85 + .15 * k); g.translate(-x, -y); g.drawImage(n.c, clamp(x - n.w / 2, 8, Wd - n.w - 8), max(it + 4, y - n.h), n.w, n.h); g.restore(); });
    }

    // ---- the title: friends at the edge of the dark ----
    poster(dt, t, calm) {
      const g = this.g; if (!art.ready) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#171330'; g.fillRect(0, 0, this.cw, this.ch); return; }
      if (!this.stage) { const m = `\n${'.'.repeat(30)}\n`.repeat(1); this.stage = { name: '', rooms: [{ m: ['.'.repeat(34), '.'.repeat(34), '.'.repeat(34), '.'.repeat(34), '.'.repeat(34), '.'.repeat(34), '.'.repeat(34), '.'.repeat(34), '...S......................E.......', '##########....===....#############', '##########...........#############', '##########...........#############', '##########^^^^^^^^^^^#############', '##################################', '##################################'].join('\n') }] }; }
      if (!this.show || this.game !== this.show) { const G = this.show = new BL.Game(BL.build(this.stage)); G.world = 0; [[6.4, 0], [15.4, 1], [8.8, 2], [22.6, 3], [4.6, 4], [24.4, 5]].forEach(([x, i]) => { const p = G.add('t' + i, i % 2, { slot: i, name: '' }); p.x = p.px = x; p.y = p.py = 9; p.face = x < 13 ? 1 : -1; p.ground = true; }); this.setLevel(G); }
      const G = this.show, p = G.players, k = (t * .28) % 4; for (const q of p) { q.ground = true; q.vx = 0; } const w = p[1]; if (k < 1) { w.x = 21.6 - k * 5.4; w.vx = -5; w.face = -1; } else if (k < 2) { w.x = 16.2; w.face = -1; } else if (k < 3) { w.x = 16.2 + (k - 2) * 5.4; w.vx = 5; w.face = 1; } else { w.x = 21.6; w.face = -1; }
      p[2].flare = k < 2.2 && k > .8 ? 1 : 0; p[2].x = 9.2; this.frame({ game: G, me: w, dt, t, calm, title: true, insets: this.h > this.w ? { top: 0, bottom: this.h * .5 } : { top: this.h * .1, bottom: 0 } }, dt);
    }
    portrait(ctx, x, y, size, slot, o) { o = o || {}; slot = (slot % 8 + 8) % 8; art.put(ctx, `${slot}.${o.sleep || o.awake === false ? 'sit' : o.cheer ? 'cheer' : 'idle'}.${floor((o.t || 0) * 4) % (o.sleep ? 2 : o.cheer ? 6 : 8)}`, x, y, size / 140); }
  }
  Render.glow = glow; Render.box = round_; Render.haze = haze; BL.Render = Render;
})(typeof globalThis !== 'undefined' ? globalThis : this);
