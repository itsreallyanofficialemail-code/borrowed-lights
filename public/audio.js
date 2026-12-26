// Borrowed Light: all sound, made on the spot with WebAudio. Wood, glass and paper; nothing harsh.
// Everything runs through one gain (master). With no AudioContext, every call quietly does nothing.
(function (root) {
  'use strict';
  const BL = root.BL = root.BL || {};
  const Ctx = root.AudioContext || root.webkitAudioContext;
  const hz = n => 440 * Math.pow(2, (n - 69) / 12); // midi note to frequency
  let ac = null, ear = null, heard = null, said = false, master, sfx, tune, room, hiss, song = null, timer = null, want = null, lastPlay = {};

  // ---- the machine ----
  function build() {
    ac = new Ctx();
    master = ac.createGain(); master.gain.value = Audio.muted ? 0 : .8;
    const soft = ac.createDynamicsCompressor(); soft.threshold.value = -16; soft.ratio.value = 5; soft.attack.value = .006; soft.release.value = .2;
    // lifted to the level of other games and videos, with a stop at the top so that nothing ever crackles (test/loud.js measures it)
    const lift = ac.createGain(); lift.gain.value = 3.6; const top = ac.createDynamicsCompressor(); top.threshold.value = -5; top.knee.value = 3; top.ratio.value = 20; top.attack.value = .001; top.release.value = .12; const out = ac.createGain(); out.gain.value = .74;
    master.connect(soft); soft.connect(lift); lift.connect(top); top.connect(out); out.connect(ac.destination);
    if (ac.createAnalyser) { ear = ac.createAnalyser(); ear.fftSize = 2048; heard = new Float32Array(2048); out.connect(ear); }
    sfx = ac.createGain(); sfx.gain.value = 1.1; sfx.connect(master);
    tune = ac.createGain(); tune.gain.value = .56; tune.connect(master);
    // a small stone room: two seconds of fading noise
    const len = Math.floor(ac.sampleRate * 1.9), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let last = 0; for (let i = 0; i < len; i++) { const k = 1 - i / len; last += ((Math.random() * 2 - 1) - last) * (.12 + .5 * k); d[i] = last * k * k * k; } }
    const verb = ac.createConvolver(); verb.buffer = ir; room = ac.createGain(); room.gain.value = .55; room.connect(verb); verb.connect(master);
    const n = Math.floor(ac.sampleRate * 2); hiss = ac.createBuffer(1, n, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    if (root.document && root.document.addEventListener) root.document.addEventListener('visibilitychange', () => { try { if (root.document.hidden) ac.suspend(); else ac.resume(); } catch (e) { /* closed */ } });
  }
  const oops = e => { if (!said) { said = true; if (root.console) console.warn('Sound trouble:', e); } }; // once, for whoever looks
  const ready = () => ac && ac.state !== 'closed';

  // One voice. o: {type, vol, a (attack), to (slide to), lp (lowpass), wet (room)}
  function tone(f, t, dur, o, out) {
    const osc = ac.createOscillator(), g = ac.createGain(), a = o.a || .004, v = Math.max(.0002, o.vol); let end = osc;
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t); if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.slide || dur));
    if (o.lp) { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.lp; osc.connect(l); end = l; }
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); if (o.hold) g.gain.setValueAtTime(v, t + a + o.hold); g.gain.exponentialRampToValueAtTime(.0001, t + Math.max(a + (o.hold || 0) + .02, dur));
    end.connect(g); g.connect(out); if (o.wet) { const w = ac.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(room); }
    osc.start(t); osc.stop(t + Math.max(a + (o.hold || 0) + .02, dur) + .05);
  }
  // Breath and paper: a slice of noise through a moving filter
  function air(t, dur, o, out) {
    const s = ac.createBufferSource(), l = ac.createBiquadFilter(), g = ac.createGain(), a = o.a || .01; s.buffer = hiss; s.loop = true;
    l.type = o.type || 'bandpass'; l.Q.value = o.q || .8; l.frequency.setValueAtTime(o.f, t); if (o.to) l.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, o.vol), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + Math.max(dur, a + .02));
    s.connect(l); l.connect(g); g.connect(out); if (o.wet) { const w = ac.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(room); }
    s.start(t, Math.random() * 1.5); s.stop(t + Math.max(dur, a + .02) + .05);
  }
  // Instruments
  const wood = (n, t, v, out) => { const f = hz(n); tone(f, t, .42, { vol: v, a: .002, wet: .25 }, out); tone(f * 3.93, t, .07, { vol: v * .28, a: .001 }, out); air(t, .025, { f: 1900, vol: v * .22, a: .001 }, out); };
  const glass = (n, t, v, out) => { const f = hz(n); tone(f, t, 1.5, { vol: v, a: .003, wet: .5 }, out); tone(f * 2.76, t, .6, { vol: v * .22, a: .002, wet: .4 }, out); tone(f * 5.4, t, .2, { vol: v * .07, a: .001 }, out); };
  const string = (n, t, v, out) => { const f = hz(n); tone(f, t, .9, { type: 'triangle', vol: v, a: .003, lp: Math.min(3200, f * 5), wet: .35 }, out); tone(f * 2.002, t, .35, { vol: v * .25, a: .002 }, out); };
  const horn = (n, t, v, out) => { const f = hz(n); tone(f, t, 1.6, { type: 'triangle', vol: v, a: .12, lp: f * 3, wet: .5 }, out); };

  // ---- one-shots ----
  const SOUND = {
    jump(t, v, o) { tone(300, t, .14, { vol: .16 * v, to: 520, a: .004 }, o); air(t, .07, { f: 1300, vol: .07 * v, to: 2200 }, o); },
    land(t, v, o, ev) { const k = Math.min(1, (ev.v || 8) / 15); tone(135, t, .13, { vol: (.1 + .2 * k) * v, to: 62 }, o); air(t, .07, { type: 'lowpass', f: 700, vol: .16 * k * v, to: 250 }, o); },
    bounce(t, v, o) { tone(190, t, .34, { vol: .26 * v, to: 620, slide: .2 }, o); tone(95, t, .16, { vol: .2 * v, to: 190 }, o); wood(76, t + .05, .1 * v, o); },
    die(t, v, o) { air(t, .4, { f: 1500, to: 260, vol: .3 * v, q: .6, wet: .3 }, o); [74, 69, 62].forEach((n, i) => glass(n, t + i * .085, .13 * v, o)); },
    back(t, v, o) { air(t, .22, { f: 500, to: 1500, vol: .14 * v }, o); wood(64, t, .1 * v, o); },
    spawn(t, v, o) { wood(69, t, .13 * v, o); glass(76, t + .08, .12 * v, o); },
    flare(t, v, o) { air(t, .75, { f: 420, to: 2600, vol: .2 * v, a: .09, wet: .4 }, o); [62, 69, 74, 78, 81].forEach((n, i) => glass(n, t + .03 + i * .035, .11 * v, o)); tone(98, t, .5, { vol: .2 * v, a: .03, to: 147 }, o); },
    hood(t, v, o) { air(t, .16, { type: 'lowpass', f: 1600, to: 240, vol: .24 * v }, o); tone(330, t, .16, { vol: .1 * v, to: 175 }, o); },
    unhood(t, v, o) { air(t, .14, { f: 600, to: 2200, vol: .14 * v }, o); tone(230, t, .18, { vol: .1 * v, to: 420 }, o); },
    spark(t, v, o) { [74, 78, 81, 86, 90].forEach((n, i) => glass(n, t + i * .07, .13 * v, o)); },
    brazier(t, v, o) { air(t, .6, { type: 'lowpass', f: 300, to: 1500, vol: .3 * v, a: .05, wet: .2 }, o); tone(110, t, .5, { vol: .18 * v, a: .03, to: 165 }, o); for (let i = 0; i < 5; i++) air(t + .1 + Math.random() * .5, .02, { f: 2200 + Math.random() * 1500, q: 3, vol: .12 * v, a: .001 }, o); },
    touch(t, v, o) { glass(81, t, .1 * v, o); },
    check(t, v, o) { [62, 69, 74].forEach((n, i) => { wood(n, t + i * .12, .2 * v, o); glass(n + 12, t + i * .12 + .02, .09 * v, o); }); },
    open(t, v, o) { air(t, .3, { type: 'lowpass', f: 260, to: 620, vol: .3 * v, a: .02, wet: .2 }, o); wood(52, t, .24 * v, o); wood(59, t + .17, .2 * v, o); },
    close(t, v, o) { air(t, .22, { type: 'lowpass', f: 560, to: 180, vol: .24 * v }, o); wood(57, t, .16 * v, o); wood(48, t + .15, .24 * v, o); },
    latch(t, v, o) { SOUND.open(t, v, o); [62, 66, 69, 74].forEach((n, i) => glass(n, t + .22 + i * .07, .13 * v, o)); },
    win(t, v, o) { [62, 66, 69, 74, 78, 81].forEach((n, i) => { string(n, t + i * .11, .2 * v, o); glass(n + 12, t + i * .11, .08 * v, o); }); [50, 57, 66, 74].forEach(n => horn(n, t + .72, .16 * v, o)); }
  };
  const UI = {
    click(t, o) { wood(76, t, .1, o); }, join(t, o) { wood(69, t, .16, o); glass(76, t + .1, .12, o); }, leave(t, o) { wood(71, t, .13, o); wood(64, t + .11, .13, o); }
  };

  // ---- music: slow chords, a small tune that keeps changing its mind, and the weather ----
  // root note, scale steps, chord roots (in scale steps), seconds per beat, how often a note falls, instrument, weather
  const SONGS = [
    { root: 50, scale: [0, 2, 3, 5, 7, 9, 10], chords: [0, 3, 4, 2], beat: .46, busy: .42, play: wood, up: 12, bed: 'marsh', pad: 820 },
    { root: 45, scale: [0, 2, 3, 5, 7, 8, 11], chords: [0, 3, 5, 4], beat: .5, busy: .4, play: string, up: 24, bed: 'wind', pad: 760 },
    { root: 52, scale: [0, 2, 4, 6, 7, 9, 11], chords: [0, 1, 4, 5], beat: .72, busy: .3, play: glass, up: 12, bed: 'mist', pad: 950 },
    { root: 43, scale: [0, 1, 3, 5, 7, 8, 10], chords: [0, 5, 3, 1], beat: .62, busy: .24, play: glass, up: 24, bed: 'cave', pad: 520 },
    { root: 47, scale: [0, 2, 4, 5, 7, 9, 10], chords: [0, 5, 3, 4], beat: .54, busy: .42, play: string, up: 12, bed: 'sea', pad: 900 }
  ];
  const note = (S, i) => S.root + S.scale[((i % 7) + 7) % 7] + 12 * Math.floor(i / 7);
  function bed(kind, out) { // a loop of filtered noise that slowly breathes
    const s = ac.createBufferSource(), l = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), deep = ac.createGain(); s.buffer = hiss; s.loop = true;
    const [type, f, q, v, rate, sway] = { marsh: ['lowpass', 420, .3, .05, .11, 140], wind: ['bandpass', 520, .9, .06, .07, 230], mist: ['bandpass', 760, .6, .045, .05, 320], cave: ['lowpass', 190, .5, .11, .06, 60], sea: ['lowpass', 620, .2, .085, .12, 380] }[kind];
    l.type = type; l.frequency.value = f; l.Q.value = q; g.gain.value = v; lfo.frequency.value = rate; deep.gain.value = sway; lfo.connect(deep); deep.connect(l.frequency); s.connect(l); l.connect(g); g.connect(out); s.start(); lfo.start();
    return () => { s.stop(); lfo.stop(); };
  }
  function begin(world) {
    const S = SONGS[world] || SONGS[0], out = ac.createGain(); out.gain.setValueAtTime(.0001, ac.currentTime); out.gain.exponentialRampToValueAtTime(1, ac.currentTime + 2.5); out.connect(tune);
    song = { S, out, world, step: 0, next: ac.currentTime + .3, line: [], stop: bed(S.bed, out) };
    if (!timer) timer = setInterval(tick, 160);
  }
  function end() {
    const s = song; song = null; if (!s) return; const t = ac.currentTime;
    s.out.gain.cancelScheduledValues(t); s.out.gain.setTargetAtTime(.0001, t, .45); setTimeout(() => { try { s.stop(); s.out.disconnect(); } catch (e) { /* already gone */ } }, 2600);
    if (timer) { clearInterval(timer); timer = null; }
  }
  function tick() {
    if (!song || !ready() || ac.state !== 'running') return;
    if (song.next < ac.currentTime - .5) song.next = ac.currentTime + .1; // we were asleep: carry on from now
    try { while (song.next < ac.currentTime + .6) { bar(song, song.next); song.next += song.S.beat * (song.step % 2 ? .94 : 1.06); song.step++; } } catch (e) { /* never let music stop the game */ }
  }
  function bar(m, t) {
    const S = m.S, at = m.step % 16, root = S.chords[Math.floor(m.step / 16) % 4], long = S.beat * 16;
    if (at === 0) {
      for (const [i, v] of [[root, .085], [root + 2, .05], [root + 4, .055]]) for (const d of [-.05, .06]) tone(hz(note(S, i) + d), t, long * 1.12, { type: 'triangle', vol: v * .5, a: long * .3, hold: long * .35, lp: S.pad, wet: .3 }, m.out);
      tone(hz(note(S, root) - 12), t, long * .9, { vol: .11, a: .25, hold: long * .2 }, m.out);
    }
    if (m.step % 64 === 0 || !m.line.length) { let k = 4; m.line = Array.from({ length: 16 }, (_, i) => { k += Math.floor(Math.random() * 5) - 2; k = Math.max(0, Math.min(9, k)); return Math.random() < S.busy * (i % 4 === 0 ? 1.7 : i % 2 ? .55 : 1.05) ? k : null; }); }
    else if (at === 0) { const i = Math.floor(Math.random() * 16); m.line[i] = Math.random() < .5 ? null : Math.floor(Math.random() * 8); }
    const n = m.line[at], rest = Math.floor(m.step / 16) % 8 >= 6; // two quiet bars in every eight
    if (n !== null && !rest) S.play(note(S, root + (n % 2 ? n + 1 : n) % 10) + S.up, t + Math.random() * .02, .085 + Math.random() * .05, m.out);
    if (S.bed === 'marsh' && Math.random() < .07) for (let i = 0; i < 3; i++) tone(2350 + Math.random() * 90, t + i * .06, .045, { vol: .007, a: .01 }, m.out); // a cricket
    if (S.bed === 'cave' && Math.random() < .09) tone(900 + Math.random() * 700, t, .09, { vol: .035, to: 1900, wet: .9 }, m.out); // a drip
    if (S.bed === 'sea' && at === 8) air(t, 3.4, { type: 'lowpass', f: 260, to: 1000, vol: .05, a: 1.7 }, m.out); // a wave
    if (S.bed === 'wind' && at === 4 && Math.random() < .5) air(t, 3, { f: 420, to: 700, q: 2.5, vol: .03, a: 1.3, wet: .4 }, m.out);
  }

  const Audio = BL.Audio = {
    muted: false,
    unlock() { // call from a tap or a key; safe to call again and again
      if (!Ctx) return;
      try { if (!ac) build(); if (ac.state !== 'running' && ac.resume) { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } if (want !== null && !song) begin(want); } catch (e) { oops(e); }
    },
    play(ev) {
      if (!ready() || ac.state !== 'running' || Audio.muted || !ev || !Object.prototype.hasOwnProperty.call(SOUND, ev.k)) return;
      const shared = ev.k === 'check' || ev.k === 'win' || ev.k === 'latch' || ev.k === 'open' || ev.k === 'close', mine = ev.mine || shared, t = ac.currentTime, key = ev.k + (mine ? 1 : 0);
      if (t - (lastPlay[key] || -1) < (mine ? .04 : .09)) return; lastPlay[key] = t; // eight friends landing at once is one thump
      try { SOUND[ev.k](t + .001, ev.mine ? 1 : shared ? .8 : .32, sfx, ev); } catch (e) { /* skip it */ }
    },
    ui(name) {
      if (!ready() || Audio.muted || !UI[name]) return; const go = () => { try { UI[name](ac.currentTime + .001, sfx); } catch (e) { oops(e); } };
      if (ac.state === 'running') go(); else if (ac.resume) { const p = ac.resume(); if (p && p.then) p.then(go, () => {}); } // the very first click counts too
    },
    // What is coming out right now, 0 to 1; -1 while the browser holds sound back.
    level() { if (!Ctx) return -1; if (!ac || ac.state !== 'running') return -1; if (!ear) return 0; ear.getFloatTimeDomainData(heard); let s = 0; for (const v of heard) s += v * v; return Math.max(0, Math.min(1, (10 * Math.log10(s / heard.length + 1e-9) + 50) / 40)); },
    music(world) { // 0..4, or null for silence. Remembered until the first tap unlocks sound
      const w = world === null || world === undefined ? null : Math.max(0, Math.min(4, world | 0)); want = w; if (!ready()) return;
      try { if (song && song.world === w) return; end(); if (w !== null) begin(w); } catch (e) { oops(e); }
    },
    setMuted(b) { Audio.muted = !!b; if (ready()) try { master.gain.setTargetAtTime(b ? 0 : .8, ac.currentTime, .05); } catch (e) { /* stay silent */ } }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
