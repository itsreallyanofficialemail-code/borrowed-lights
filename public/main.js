// Borrowed Light: screens, controls and the frame loop.
(function (root) {
  'use strict';
  const BL = root.BL, $ = id => document.getElementById(id), body = document.body;
  const WORLDS = ['The Old Graveyard', 'Twin Gates', 'The Fog Wood', 'The Restless Dark', 'The Lamp Hall', 'Bone Cellars', 'Mirror Halls', 'The Crumbling Stair', 'Windworks', 'Clockwork Crypt', 'The Long Night', 'The Hollow Crown'], UI = BL.UI;
  const now = () => performance.now() / 1000;
  const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem('borrowed-light.' + k)); return v ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('borrowed-light.' + k, JSON.stringify(v)); } catch (e) { /* private window */ } } };
  const calmQ = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const cv = $('stage'), paint = new BL.Render(cv), sound = BL.Audio; let settings = null; // the page for them, once it's loaded

  UI.paint = paint; let party = null, screen = 'title', done = store.get('done', {}), joining = false;

  // ---- sizes ----
  let touch = !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
  const mode = () => { UI.touch = touch; $('keys').textContent = touch ? 'Flare makes your light big for a moment. Hide covers it. Swap changes hero when you play alone.' : 'Move with A and D or the arrows, jump with Space. E flares, Q hides your light, Tab swaps, R goes back to the last lantern post.'; body.classList.toggle('touch', touch); body.classList.toggle('keys', !touch); };
  const size = () => paint.resize(root.innerWidth, root.innerHeight, root.devicePixelRatio || 1);
  root.addEventListener('resize', size); mode(); size();
  const insets = () => ({ top: 50, bottom: party && party.watch ? (root.innerHeight > root.innerWidth ? 130 : 40) : touch ? (root.innerHeight > root.innerWidth ? 200 : 24) : 10 });

  // ---- screens ----
  function show(s) {
    screen = s;
    $('title').hidden = s !== 'title'; $('lobby').hidden = s !== 'lobby';
    $('hud').hidden = s !== 'game'; const w = !!(party && party.watch); $('pad').hidden = s !== 'game' || w; $('show').hidden = s !== 'game' || !w;
    $('menu').hidden = $('won').hidden = $('says').hidden = true;
    const sh = document.querySelector('claude-share'); if (sh) sh.hidden = s !== 'lobby' || !party || !party.line;
    if (s === 'title') sound.music(null);
    if (s !== 'game') release();
  }
  let toastT = 0;
  function toast(t, s) { $('toast').textContent = t; $('toast').hidden = false; toastT = now() + (s || 3.5); }

  // ---- joining ----
  $('name').value = store.get('name', ''); $('party').value = store.get('party', 'main');
  $('name').addEventListener('input', () => store.set('name', $('name').value));
  $('party').addEventListener('input', () => store.set('party', $('party').value));
  // On the website the address names the party, so a link brings friends straight in. The page on Claude has no BL.place.
  const place = BL.place, invited = place ? place.party() : '', playText = () => invited && $('party').value.trim().toLowerCase() === invited ? 'Join the party' : 'Play with friends', NOTE = $('tnote').textContent;
  const welcome = () => { const y = playText() !== 'Play with friends'; $('play').textContent = playText(); $('tnote').textContent = y ? 'You\'re invited to the party "' + invited + '". Type your name, then join in.' : place ? 'Friends who use the same party name, or open your link, land in your game. Up to 8 can play.' : NOTE; };
  if (invited) $('party').value = invited; if (place) { welcome(); $('party').addEventListener('input', welcome); }
  const address = code => { if (place) place.set(code); };
  let copied = 0;
  async function copy(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* the old way */ }
    const a = document.createElement('textarea'); a.value = t; a.readOnly = true; a.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px;user-select:text;-webkit-user-select:text'; body.append(a); a.select(); a.setSelectionRange(0, t.length); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* no */ } a.remove(); return ok;
  }
  $('icopy').addEventListener('click', async () => { if (!party) return; sound.ui('click'); if (await copy(place.link(party.code))) { $('icopy').textContent = 'Copied'; copied = now() + 2.5; } else toast("Your browser didn't let me copy it. Copy it from the address bar instead.", 6); });
  $('ishare').addEventListener('click', () => { if (party) navigator.share({ title: 'Borrowed Light', text: 'Play Borrowed Light with me', url: place.link(party.code) }).catch(() => { /* they changed their mind */ }); });
  function invite() { const on = !!(place && party && party.line && !party.watch); $('invite').hidden = !on; if (on) { $('ilink').textContent = place.show(party.code); $('ishare').hidden = !navigator.share; } }

  $('join').addEventListener('submit', e => { e.preventDefault(); enter(true); });
  $('solo').addEventListener('click', () => enter(false)); $('watch').addEventListener('click', () => watch());

  $('wprev').addEventListener('click', () => { UI.world--; sound.ui('click'); }); $('wnext').addEventListener('click', () => { UI.world++; sound.ui('click'); });
  $('ctext').textContent = BL.CREDITS.map(c => c.join(': ')).join('. ');
  const cred = o => { $('credits').hidden = !o; $('join').hidden = $('tcred').hidden = o; }; $('tcred').addEventListener('click', () => cred(true)); $('cclose').addEventListener('click', () => cred(false));
  let swipe = null; $('stage').addEventListener('pointerdown', e => { swipe = [e.clientX, e.clientY]; }); root.addEventListener('pointerup', e => { if (swipe && screen === 'lobby') { const dx = e.clientX - swipe[0]; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - swipe[1])) (dx < 0 ? $('wnext') : $('wprev')).click(); } swipe = null; });
  BL.note = text => toast(text, 10);

  // ---- watching the bots ----
  let bots = null, slow = false;
  function watch() { if (joining) return; sound.unlock(); sound.ui('click'); party = new BL.Party(null, 'Sol', 'main', now, hear); party.watch = true; address(''); show('lobby'); lobby(); }
  function takeOver() { if (!party || !party.watch) return; party.watch = false; bots = null; show('game'); hudKey = ''; toast(touch ? 'Your turn. Swap changes between the two heroes.' : 'Your turn. Tab swaps between the two heroes.', 5); }

  async function enter(online) {
    if (joining) return; joining = true; sound.unlock(); sound.ui('click'); $('name').blur(); $('party').blur();
    const name = $('name').value.trim() || 'Lantern', code = ($('party').value.trim() || 'main').toLowerCase();
    let line = null;
    if (online) {
      $('play').textContent = 'Joining...';
      try { line = await Promise.race([BL.connect(code), new Promise(r => setTimeout(r, 15000, null))]); } catch (e) { line = null; }
      $('play').textContent = playText();
      if (!line) { joining = false; $('tnote').textContent = BL.why || (root.BL_SERVER ? "Online play couldn't connect. Check your internet connection, then try again. You can still play alone." : "Online play couldn't connect here. Check your internet connection, then try again. You can still play alone."); return; }
    }
    joining = false;
    party = new BL.Party(line, name, code, now, hear); if (settings) party.want = mine0(); address(line ? code : ''); show('lobby'); lobby();
  }
  function leave(why) { if (party) party.close(); party = null; address(''); show('title'); if (why) toast(why, 6); }

  function hear(kind, d) {
    if (kind === 'run' && party && party.watch && d.l >= 0 && !BL.DEMO[d.l]) { let k = d.l + 1; while (k < BL.LEVELS.length && !BL.DEMO[k]) k++; party.start(k < BL.LEVELS.length ? k : -1); return; }
    if (kind === 'run') { if (d.l < 0) { show('lobby'); lobby(); sound.music(null); } else { paint.setLevel(party.game); bots = party.watch ? new BL.Bots(d.l) : null; show('game'); sound.music(party.game.world); hudKey = ''; banner(party.game); } }
    else if (kind === 'join') { toast(d.name + ' joined'); sound.ui('join'); }
    else if (kind === 'leave') { toast(d.name + ' left'); sound.ui('leave'); }
    else if (kind === 'full') leave('That party already has 8 players. Pick another party name.');
    else if (kind === 'twin' && d && party && party.watch) { const l = party.game.get('twin'); if (l) l.name = 'Luna'; }
    else if (kind === 'twin' && d && !hear.told) { hear.told = true; toast(touch ? "Nobody else is here, so you play two heroes. Swap changes between them." : "Nobody else is here, so you play two heroes. Tab swaps between them.", 6); }
    else if (kind === 'line') { if (d.up === false && !d.why) downAt = now(); else if (d.up) { if (downAt === -1) toast('Back online'); downAt = 0; } if (d.why) toast("The connection to your friends ended. Reload the page to join again.", 8); }
    else if (kind === 'done') won(d);
  }
  let downAt = 0, bannerT = 0;
  function banner(g) { $('bnum').textContent = 'Level ' + (g.index + 1); $('bname').textContent = BL.LEVELS[g.index].name; $('banner').hidden = false; UI.bannerT = bannerT = now() + 2.4; }

  // ---- lobby ----
  function lobby() {
    const w = $('worlds'); w.textContent = ''; UI.done = done; const count = Math.max(...BL.LEVELS.map(L => L.world)) + 1;
    WORLDS.slice(0, count).forEach((name, i) => {
      const s = document.createElement('div'), h = document.createElement('h3'); h.textContent = name; s.append(h); w.append(s);
      BL.LEVELS.forEach((L, k) => { if (L.world !== i || party.watch && !BL.DEMO[k]) return; const b = document.createElement('button'); b.dataset.k = k; b.textContent = 'Level ' + (k + 1) + ', ' + L.name + (done[k] ? ', done' : ''); b.addEventListener('click', () => { sound.unlock(); sound.ui('click'); go(k); }); s.append(b); });
    });
    if (party.game) UI.world = party.game.world; else if (!lobby.once) { lobby.once = true; let k = 0; while (done[k] && k < BL.LEVELS.length - 1) k++; UI.world = BL.LEVELS[k].world; }
    folkKey = ''; invite();
  }
  const stars = s => [0, 1, 2].map(i => s >> i & 1 ? '\u2605' : '\u2606').join('');
  let folkKey = '';
  function folk() {
    const m = party.members(), key = m.map(p => p.id + p.slot + p.name + p.awake).join() + party.settled + party.want[5] + party.leader().id;
    if (key === folkKey) return; folkKey = key;
    const f = $('folk'); f.textContent = ''; for (const p of m) { const t = document.createElement('span'); t.textContent = p.name + (p.me ? ' (you)' : ''); f.append(t); }
    $('lhead').textContent = party.watch ? 'Watch the bots' : !party.line ? 'Playing alone' : m.length > 1 ? 'Your party: ' + m.length + ' of 8' : 'Your party';
    $('lnote').textContent = party.watch ? 'Pick a level and two bots, Sol and Luna, show you the way through it. You can take over whenever you like.' : !party.line ? 'You play two heroes and swap between them. Pick a level.'
      : !party.settled ? 'Looking for your friends...'
      : m.length > 1 ? BL.SET.pick[party.want[5]] ? (party.leading() ? 'You pick' : party.leader().name + ' picks') + ' the level, and everyone goes there together.' : 'Anyone can pick a level, and everyone goes there together.'
      : place ? 'Send this link to your friends. Whoever opens it lands in this party, even halfway through a level.'
      : 'Friends appear here when they open this page and join the party "' + party.code + '". Pick a level now if you like: they can join halfway.';
  }

  // ---- winning ----
  function won(g) {
    const k = g.index; if (!party.watch) { const old = done[k] || { s: 0 }; done[k] = { s: old.s | g.sp }; store.set('done', done); }
    const falls = g.players.reduce((a, p) => a + p.deaths, 0), last = k + 1 >= BL.LEVELS.length;
    $('wonHead').textContent = last ? 'The lamp is lit' : "Everyone's home"; 
    $('wonText').textContent = (last ? 'That was the last level. ' : '') + Math.floor(g.t / 60) + ':' + String(Math.floor(g.t % 60)).padStart(2, '0') + ', ' + falls + (falls === 1 ? ' fall' : ' falls') + ' between you.';
    if (party.watch && !last) $('wonText').textContent = 'The bots go on to level ' + (k + 2) + ' by themselves.';
    $('wonNext').textContent = last ? 'Back to the levels' : 'Next level';
    $('menu').hidden = true; $('won').hidden = false; release();
  }
  // Off to a level (-1: the list of them), unless picking is the host's.
  function go(l) { if (party.line && BL.SET.pick[party.want[5]] && !party.leading()) return toast(party.leader().name + ' picks the levels'); party.start(l); }
  $('wonNext').addEventListener('click', () => { if (party && party.game) go(party.game.index + 1 < BL.LEVELS.length ? party.game.index + 1 : -1); });

  $('take').addEventListener('click', () => takeOver());
  $('slow').addEventListener('click', () => { slow = !slow; $('slow').textContent = slow ? 'Normal speed' : 'Slower'; });
  $('skip').addEventListener('click', () => party && party.game && party.start(party.game.index + 1 < BL.LEVELS.length ? party.game.index + 1 : -1));

  // ---- menu ----
  const menu = open => { $('menu').hidden = !open; if (open) release(); };
  $('mbtn').addEventListener('click', () => menu(true)); $('mgo').addEventListener('click', () => menu(false));
  $('mback').addEventListener('click', () => { if (!party.watch) pulse.re = true; menu(false); });
  $('mre').addEventListener('click', () => go(party.run.l));
  $('mlv').addEventListener('click', () => go(-1));
  $('mleave').addEventListener('click', () => leave()); $('lleave').addEventListener('click', () => leave());
  const mute = b => { sound.setMuted(b); store.set('muted', b); UI.muted = b; $('msnd').textContent = 'Sound: ' + (b ? 'off' : 'on'); };
  $('msnd').addEventListener('click', () => mute(!sound.muted)); mute(!!store.get('muted', false));

  // ---- settings ----
  // The leader's count for everybody, from the next level on. What this player likes is kept here, as places in BL.SET's lists.
  const mine0 = () => BL.setting(store.get('settings', null)) || BL.USUAL.slice(), wants = () => party ? party.want : mine0(), NAMES = Object.keys(BL.SET);
  import(BL.KIT || './kit/settings.js').then(K => {
    const at = (id, name, icon, say) => ({ id, name, icon, pick: BL.SET[id].map((_, i) => i), def: BL.USUAL[NAMES.indexOf(id)], say: i => say[i] });
    const t = K.table([at('light', 'Your light', 'light', ['Usual', 'Big', 'Huge']), at('flare', 'Next flare after', 'rocket', ['2 s', '5 s', '10 s']), at('pace', 'Monsters', 'monster', ['Sleepy', 'Usual', 'Quick']), at('pick', 'Who picks the level', 'map', ['Anyone', 'The host']),
      { id: 'posts', name: 'Lantern posts', icon: 'lantern', on: true }, { id: 'fate', name: 'One falls, all fall', icon: 'skull', on: false }]);
    const to = a => t.clean({ light: a[0], flare: a[1], pace: a[2], posts: !a[3], fate: !!a[4], pick: a[5] }), from = v => [v.light, v.flare, v.pace, v.posts ? 0 : 1, v.fate ? 1 : 0, v.pick];
    settings = K.page({ table: t, mine: () => !party || !party.line || party.leading(), who: () => party ? party.leader().name : '', get: () => to(wants()), dirty: () => !!(party && party.game && !party.watch && wants().slice(0, 5).join() !== (party.run.cf || BL.USUAL).slice(0, 5).join()), later: 'Next level', go: 'Restart now',
      set(cf) { const a = from(t.all(cf)); store.set('settings', a); if (party) { party.want = a; party.touch(); party.sentAt = 0; } }, start() { $('menu').hidden = true; party.start(party.run.l); }, sound: () => sound.ui('click'), moved: open => { if (open) release(); } });
    if (party && party.others.size === 0) party.want = mine0();
    for (const id of ['tset', 'lset', 'mset']) { $(id).hidden = false; $(id).addEventListener('click', () => { sound.unlock(); settings.show(); }); }
    if (/[?&]settings=1/.test(root.location.search)) setTimeout(settings.show, 900);
  }).catch(() => { /* an old browser: everything as usual */ });

  // ---- controls ----
  const held = { l: 0, r: 0, j: 0 }, pulse = { flare: false, hood: false, re: false }, down = {};
  function release() { held.l = held.r = held.j = 0; for (const k in down) down[k] = false; padDown.clear(); padMarks(); }
  function act(k) {
    if (!party || screen !== 'game' || party.watch) return;
    party.touch();
    if (k === 'swap') { if (party.swap()) sound.ui('click'); }
    else if (k === 'say') $('says').hidden = !$('says').hidden;
    else pulse[k] = true;
  }
  const KEY = { KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'j', KeyW: 'j', ArrowUp: 'j' };
  const TAP = { KeyE: 'flare', ShiftLeft: 'flare', ShiftRight: 'flare', KeyQ: 'hood', KeyS: 'hood', ArrowDown: 'hood', Tab: 'swap', KeyX: 'swap', KeyR: 're' };
  root.addEventListener('keydown', e => {
    sound.unlock();
    if (screen !== 'game' || settings && settings.open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { menu($('menu').hidden); e.preventDefault(); return; }
    if (!$('menu').hidden || !$('won').hidden) return;
    if (touch) { touch = false; mode(); }
    if (KEY[e.code]) { down[e.code] = true; party.touch(); keys(); e.preventDefault(); }
    else if (TAP[e.code]) { if (!e.repeat) act(TAP[e.code]); e.preventDefault(); }
    else if (/^Digit[1-6]$/.test(e.code) && !e.repeat) { party.touch(); party.emote(+e.code[5] - 1); $('says').hidden = true; }
  });
  root.addEventListener('keyup', e => { if (KEY[e.code]) { down[e.code] = false; keys(); } });
  function keys() { held.l = held.r = held.j = 0; for (const k in down) if (down[k]) held[KEY[k]] = 1; }
  root.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (party) { party.hidden = document.hidden; if (!document.hidden) party.touch(); party.sentAt = 0; party.after(); } if (document.hidden) release(); });

  // Touch: a finger may slide from one button to the next.
  const padDown = new Map(), PAD = { bl: 'l', br: 'r', bj: 'j' }, PTAP = { bf: 'flare', bh: 'hood', bs: 'swap', be: 'say' };
  const under = e => { const t = document.elementFromPoint(e.clientX, e.clientY); const b = t && t.closest && t.closest('#pad button'); return b ? b.id : ''; };
  function padMarks() { const on = new Set(padDown.values()); for (const id in PAD) $(id).classList.toggle('on', on.has(id)); }
  const pads = () => { const on = new Set(padDown.values()); for (const id in PAD) held[PAD[id]] = on.has(id) ? 1 : 0; padMarks(); };
  $('pad').addEventListener('pointerdown', e => {
    sound.unlock(); const id = under(e); if (!id) return; e.preventDefault();
    if (e.pointerType === 'touch' && !touch) { touch = true; mode(); }
    if (PTAP[id]) { act(PTAP[id]); return; }
    try { if (e.target.releasePointerCapture) e.target.releasePointerCapture(e.pointerId); } catch (_) { /* had none */ }
    padDown.set(e.pointerId, id); if (party) party.touch(); pads();
  });
  root.addEventListener('pointermove', e => { if (!padDown.has(e.pointerId)) return; const was = padDown.get(e.pointerId), id = under(e); if (was !== 'bj' && (id === 'bl' || id === 'br') && id !== was) { padDown.set(e.pointerId, id); pads(); } });
  for (const k of ['pointerup', 'pointercancel']) root.addEventListener(k, e => { if (padDown.delete(e.pointerId)) pads(); });
  // A keyboard press on a focused pad button still works.
  for (const id in PTAP) $(id).addEventListener('click', e => { if (e.detail === 0) act(PTAP[id]); });
  root.addEventListener('contextmenu', e => { if (screen === 'game') e.preventDefault(); });
  root.addEventListener('pointerdown', e => { sound.unlock(); if (e.pointerType === 'touch' && !touch) { touch = true; mode(); } }, true);
  BL.EMOTES.forEach((t, i) => { const b = document.createElement('button'); b.textContent = t; b.addEventListener('click', () => { party.touch(); party.emote(i); $('says').hidden = true; }); $('says').append(b); });

  // Gamepad: stick or d-pad, A jumps, X flares, B hoods, Y swaps, Start opens the menu.
  const gpWas = {}; let gp = { l: 0, r: 0, j: 0 };
  function gamepad() {
    gp = { l: 0, r: 0, j: 0 }; let list = []; try { list = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return; }
    for (const g of list) if (g && g.connected) {
      const b = i => !!(g.buttons[i] && g.buttons[i].pressed), x = g.axes[0] || 0;
      if (x < -.35 || b(14)) gp.l = 1; if (x > .35 || b(15)) gp.r = 1; if (b(0)) gp.j = 1;
      if ((gp.l || gp.r || gp.j) && party) party.touch();
      for (const [i, k] of [[2, 'flare'], [1, 'hood'], [3, 'swap'], [9, 'menu']]) { const n = g.index + ':' + i; if (b(i) && !gpWas[n]) k === 'menu' ? screen === 'game' && menu($('menu').hidden) : act(k); gpWas[n] = b(i); }
      break;
    }
  }

  // ---- the loop ----
  let last = now(), acc = 0, hudKey = '';
  function hud(g, me) {
    const n = g.awakeCount(); let home = 0; for (const p of g.players) if (p.awake && p.home && !(p.dead > 0)) home++;
    const key = [g.index, g.sp, home, n, party.twin, party.active, me.hood, touch].join();
    if (key !== hudKey) {
      hudKey = key;
      $('where').textContent = (g.index + 1) + '. ' + BL.LEVELS[g.index].name; $('sparks').textContent = stars(g.sp); $('home').textContent = 'Home ' + home + '/' + n;
      $('bs').hidden = !party.twin; $('bh').textContent = me.hood ? 'Show your light' : 'Hide your light';
    }
  }
  function frame() {
    const t = now(); let dt = Math.min(.1, Math.max(0, t - last)); last = t;
    if (Math.abs(dt - BL.DT) < .002) dt = BL.DT; // one step a frame on an ordinary screen, so motion is even
    if (!$('toast').hidden && t > toastT) $('toast').hidden = true;
    if (!$('banner').hidden && (t > bannerT || screen !== 'game')) $('banner').hidden = true;
    if (copied && t > copied) { copied = 0; $('icopy').textContent = 'Copy link'; }
    if (downAt > 0 && t - downAt > 2) { downAt = -1; toast('Connection lost, trying again...', 6); }
    if (party) { party.before(dt); }
    if (party && screen === 'lobby') folk(); if (settings) settings.tick();
    if (party && screen === 'game' && party.game) {
      gamepad();
      const g = party.game, idle = !$('menu').hidden || !!(settings && settings.open);
      acc = Math.min(acc + dt * (bots ? slow ? .45 : .85 : 1), .12);
      while (acc >= BL.DT - 1e-6) {
        acc -= BL.DT;
        if (bots) { if (!idle) { const b = bots.next(g); party.active = bots.who; g.step(b); } continue; }
        const mine = party.active, inp = {}, still = idle || g.done;
        inp[mine] = still ? {} : { l: held.l || gp.l, r: held.r || gp.r, j: held.j || gp.j, flare: pulse.flare, hood: pulse.hood, re: pulse.re };
        if (pulse.re && party.twin) inp[mine === 'me' ? 'twin' : 'me'] = { re: true };
        pulse.flare = pulse.hood = pulse.re = false;
        g.step(inp);
      }
      const me = g.get(party.active) || party.me;
      for (const ev of g.ev) { ev.mine = ev.id === 'me' || ev.id === 'twin'; paint.fx(ev); sound.play(ev); }
      g.ev.length = 0;
      for (const [id, e] of party.emotes) if (e.until < t) party.emotes.delete(id);
      hud(g, me); if (bots && $('tell').textContent !== bots.text) $('tell').textContent = bots.text;
      paint.frame({ game: g, me, dt, t, emotes: party.emotes, insets: insets(), calm: calmQ.matches }, dt);
    } else paint.poster(dt, t, calmQ.matches);
    UI.party = party; UI.draw(paint.g, root.innerWidth, root.innerHeight, paint.dpr, t, screen);
    if (party) party.after();
  }
  function loop() { root.requestAnimationFrame(loop); frame(); }
  // A hidden page still tells its friends it is asleep.
  setInterval(() => { if (document.hidden && party) { party.before(0); party.after(); } }, 1000);
  BL.app = { get party() { return party; }, get bots() { return bots; }, watch, takeOver, get screen() { return screen; }, enter, frame, held, pulse, act, leave };
  show('title'); if (!root.BL_MANUAL) loop();
  if (invited && store.get('name', '').trim()) enter(true); // they've played before: straight in
})(typeof globalThis !== 'undefined' ? globalThis : this);
