// The settings page of every game. A game only says what can be changed; the page, what is remembered, and who may change it
// are the same everywhere.
//   {id, name, icon, pick: [values], def, say: v => text, note}   one of these. Up to five show as buttons, more as an arrow row
//   {id, name, icon, on: true | false, note}                      yes or no; `on` is what it is by itself
//   {id, name, many: [[value, name, picture]], least: 1}          pictures, any number of them. All are on by themselves
//      (a picture can also be a function that makes an element)
//   when: v => bool    only shows (and only counts) while that is true
const HERE = new URL('.', import.meta.url).href, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const P = { gear: 'M237.94,107.21a8,8,0,0,0-3.89-5.4l-29.83-17-.12-33.62a8,8,0,0,0-2.83-6.08,111.91,111.91,0,0,0-36.72-20.67,8,8,0,0,0-6.46.59L128,41.85,97.88,25a8,8,0,0,0-6.47-.6A111.92,111.92,0,0,0,54.73,45.15a8,8,0,0,0-2.83,6.07l-.15,33.65-29.83,17a8,8,0,0,0-3.89,5.4,106.47,106.47,0,0,0,0,41.56,8,8,0,0,0,3.89,5.4l29.83,17,.12,33.63a8,8,0,0,0,2.83,6.08,111.91,111.91,0,0,0,36.72,20.67,8,8,0,0,0,6.46-.59L128,214.15,158.12,231a7.91,7.91,0,0,0,3.9,1,8.09,8.09,0,0,0,2.57-.42,112.1,112.1,0,0,0,36.68-20.73,8,8,0,0,0,2.83-6.07l.15-33.65,29.83-17a8,8,0,0,0,3.89-5.4A106.47,106.47,0,0,0,237.94,107.21ZM128,168a40,40,0,1,1,40-40A40,40,0,0,1,128,168Z', x: 'M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z', back: 'M168,48V208a8,8,0,0,1-13.66,5.66l-80-80a8,8,0,0,1,0-11.32l80-80A8,8,0,0,1,168,48Z', on: 'M181.66,133.66l-80,80A8,8,0,0,1,88,208V48a8,8,0,0,1,13.66-5.66l80,80A8,8,0,0,1,181.66,133.66Z', ok: 'M243.31,90.91l-128.4,128.4a16,16,0,0,1-22.62,0l-71.62-72a16,16,0,0,1,0-22.61l20-20a16,16,0,0,1,22.58,0L104,144.22l96.76-95.57a16,16,0,0,1,22.59,0l19.95,19.54A16,16,0,0,1,243.31,90.91Z' };
export const sign = n => `<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${P[n]}"/></svg>`;
if (!document.querySelector('link[href$="kit/settings.css"]')) { const l = el('link'); l.rel = 'stylesheet'; l.href = HERE + 'settings.css'; document.head.prepend(l); } // before the game's own styles, so that those win

// Two that most games want: how many bots, and how good they are.
export const BOTS = (o = {}) => ({ id: 'bots', name: 'Bots', icon: 'bots', pick: [-1, 0, 1, 2, 3, 4, 5, 6, 7], def: -1, say: v => v < 0 ? 'Auto' : v ? String(v) : 'None', ...o });
export const SKILL = (o = {}) => ({ id: 'skill', name: 'Bots are', icon: 'skill', pick: [0, 1, 2], def: 1, say: v => ['Slow', 'Fair', 'Sharp'][v], when: v => v.bots !== 0, ...o });
export const clock = s => s < 60 ? s + ' s' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

// The list with its rules. Only what differs from the usual travels and is kept: {} means everything as it is by itself.
export function table(items) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), usual = i => i.many ? i.def || i.many.map(m => m[0]) : i.pick ? i.def : !!i.on;
  const right = (i, v) => i.many ? Array.isArray(v) ? (l => l.length >= (i.least || 1) ? l : undefined)(i.many.map(m => m[0]).filter(x => v.includes(x))) : undefined : i.pick ? i.pick.find(x => x === v) : typeof v === 'boolean' ? v : undefined;
  return {
    items,
    // what came from storage or from another page: anything unknown or out of range falls away
    clean(raw) { const o = {}; if (raw && typeof raw === 'object') for (const i of items) { const v = right(i, raw[i.id]); if (v !== undefined && !same(v, usual(i))) o[i.id] = v; } return o; },
    all(cf) { const o = {}; for (const i of items) o[i.id] = cf && cf[i.id] !== undefined ? cf[i.id] : usual(i); return o; },
    usual, same
  };
}
// What this player set last time. &set={"rounds":2} in the address goes first, for trying things.
export const saved = (id, t) => { try { const q = new URLSearchParams(location.search).get('set'); return t.clean(JSON.parse(q || localStorage.getItem('set.' + id) || '{}')); } catch (e) { return {}; } };
export const keep = (id, cf) => { try { if (Object.keys(cf).length) localStorage.setItem('set.' + id, JSON.stringify(cf)); else localStorage.removeItem('set.' + id); } catch (e) { /* fine, it holds for this visit */ } };

// The page itself. o: {table, mine(): may I change them, who(): the name of who may, get(): what counts now or is waiting,
//   dirty(): is something waiting for the next game, set(cf), start(), later: words for "keep playing", sound(name), moved(open)}
export function page(o) {
  const t = o.table, root = el('div'), box = el('div', 'st-box'), head = el('div', 'st-head'), list = el('div', 'st-list'), foot = el('div', 'st-foot'), who = el('p', 'st-who'), rows = []; root.id = 'set'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Settings');
  const x = el('button', 'st-x'), reset = el('button', 'st-reset', 'Reset'), later = el('button', 'st-later', o.later || 'Next game'), go = el('button', 'st-go', o.go || 'Start now'); x.innerHTML = sign('x'); x.setAttribute('aria-label', 'Close'); for (const b of [x, reset, later, go]) b.type = 'button';
  head.append(el('h2', '', 'Settings'), who, x); foot.append(reset, later, go); box.append(head, list, foot); box.tabIndex = -1; root.append(box); document.body.append(root);
  let cf = {}, key = '', from = null; const snd = n => { if (o.sound) o.sound(n); };
  const put = (id, v) => { if (!o.mine()) return; cf = t.clean({ ...t.all(cf), [id]: v }); o.set(cf); snd('tap'); draw(); };
  for (const i of t.items) {
    const r = el('section', 'st-row' + (i.many ? ' st-wide' : i.pick ? '' : ' st-yes')), name = el('b', 'st-name', i.name); name.id = 'st-' + i.id; r.dataset.id = i.id; const top = el('div', 'st-top'); if (i.icon) { const im = el('img'); im.src = /[/.]/.test(i.icon) ? i.icon : HERE + 'set/' + i.icon + '.webp'; im.alt = ''; top.append(im); } const tx = el('div'); tx.append(name); if (i.note) tx.append(el('small', '', i.note)); top.append(tx); r.append(top);
    let show;
    if (i.many) {
      const g = el('div', 'st-tiles'); g.setAttribute('role', 'group'); g.setAttribute('aria-labelledby', name.id); const bs = i.many.map(([v, n, pic]) => { const b = el('button', 'st-tile'); b.type = 'button'; b.setAttribute('role', 'checkbox'); if (typeof pic === 'function') b.append(pic()); else if (pic) { const im = el('img'); im.src = pic; im.alt = ''; im.loading = 'lazy'; b.append(im); } b.append(el('span', '', n)); const c = el('em'); c.innerHTML = sign('ok'); b.append(c); b.addEventListener('click', () => { const was = t.all(cf)[i.id], full = was.length === i.many.length && i.many.length > 3; let next = full ? [v] : was.includes(v) ? was.filter(y => y !== v) : [...was, v]; if (next.length < (i.least || 1)) { if (full) next = i.many.map(m => m[0]).filter(y => y !== v); else { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); return; } } put(i.id, next); }); g.append(b); return [v, b]; });
      const every = el('button', 'st-every', 'All'); every.type = 'button'; every.addEventListener('click', () => put(i.id, i.many.map(m => m[0]))); top.append(every); r.append(g); if (i.many.some(m => m[2])) g.classList.add('pics');
      show = (v, mine) => { for (const [k, b] of bs) { b.setAttribute('aria-checked', v.includes(k)); b.disabled = !mine; } every.hidden = !mine || v.length === i.many.length; };
    } else if (i.pick && i.pick.length <= 5) {
      const g = el('div', 'st-pick'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-labelledby', name.id); const bs = i.pick.map(v => { const b = el('button', '', i.say ? i.say(v) : String(v)); b.type = 'button'; b.setAttribute('role', 'radio'); b.addEventListener('click', () => put(i.id, v)); g.append(b); return [v, b]; }); g.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!d) return; e.preventDefault(); const k = bs.findIndex(b => b[1] === document.activeElement), n = bs[(k + d + bs.length) % bs.length]; n[1].focus(); put(i.id, n[0]); }); r.append(g);
      show = (v, mine) => { for (const [k, b] of bs) { const on = k === v; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; b.disabled = !mine; } };
    } else if (i.pick) {
      const g = el('div', 'st-step'), a = el('button'), b = el('button'), n = el('span'); a.type = b.type = 'button'; a.innerHTML = sign('back'); b.innerHTML = sign('on'); a.setAttribute('aria-label', i.name + ', less'); b.setAttribute('aria-label', i.name + ', more'); n.setAttribute('role', 'status'); const by = d => { const k = i.pick.indexOf(t.all(cf)[i.id]) + d; if (i.pick[k] !== undefined) put(i.id, i.pick[k]); }; a.addEventListener('click', () => by(-1)); b.addEventListener('click', () => by(1)); g.append(a, n, b); r.append(g);
      show = (v, mine) => { const s = i.say ? i.say(v) : String(v), k = i.pick.indexOf(v); if (n.textContent !== s) { n.textContent = s; n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); } a.disabled = !mine || !k; b.disabled = !mine || k === i.pick.length - 1; };
    } else {
      const b = el('button', 'st-switch'); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-labelledby', name.id); b.append(el('i')); b.addEventListener('click', e => { e.stopPropagation(); put(i.id, !t.all(cf)[i.id]); }); r.addEventListener('click', () => { if (!b.disabled) put(i.id, !t.all(cf)[i.id]); }); r.append(b);
      show = (v, mine) => { b.setAttribute('aria-checked', v); b.disabled = !mine; };
    }
    list.append(r); rows.push([i, r, show]);
  }
  function draw() {
    const mine = o.mine(), v = t.all(cf), wait = o.dirty(), k = JSON.stringify([cf, mine, wait, o.who()]); if (k === key) return; key = k; root.classList.toggle('st-look', !mine); who.textContent = mine ? '' : o.who() + ' picks these'; who.hidden = mine;
    for (const [i, r, show] of rows) { r.hidden = !!i.when && !i.when(v); show(v[i.id], mine); r.classList.toggle('st-new', cf[i.id] !== undefined); }
    reset.hidden = !mine || !Object.keys(cf).length; later.hidden = !mine || !wait; go.textContent = mine && wait ? o.go || 'Start now' : mine ? 'Play' : 'Okay';
  }
  const api = {
    root, get open() { return !root.hidden; },
    show() { if (!root.hidden) return; from = document.activeElement; root.hidden = false; key = ''; api.tick(); list.scrollTop = 0; box.focus({ preventScroll: true }); if (o.moved) o.moved(true); snd('open'); },
    hide() { if (root.hidden) return; root.hidden = true; if (from && from.focus) from.focus({ preventScroll: true }); if (from && from.blur) from.blur(); if (o.moved) o.moved(false); },
    toggle() { root.hidden ? api.show() : api.hide(); },
    tick() { if (root.hidden) return; cf = t.clean(o.get()); draw(); } // call it now and then: somebody else may be the one who changes things
  };
  x.addEventListener('click', api.hide); later.addEventListener('click', api.hide); go.addEventListener('click', () => { const start = o.mine() && o.dirty(); api.hide(); if (start) o.start(); }); reset.addEventListener('click', () => { if (o.mine()) { cf = {}; o.set(cf); snd('tap'); draw(); } });
  root.addEventListener('pointerdown', e => { if (e.target === root) api.hide(); }); for (const n of ['keydown', 'keyup']) root.addEventListener(n, e => { if (n === 'keydown' && e.key === 'Escape') api.hide(); if (n === 'keydown' && e.key === 'Tab') { const f = [...root.querySelectorAll('button:not([disabled])')].filter(b => b.offsetParent && b.tabIndex >= 0), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); } } e.stopPropagation(); }); // the game behind it hears no keys
  return api;
}
