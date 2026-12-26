// Borrowed Light on Cloudflare Pages: hands out the game, introduces the players of a party to each other, and gets the
// TURN (relay) details from Metered. After the introduction players talk directly, so nothing of the game passes here.
//   POST /api/party  {op: join | look | leave, party, id, key, ...}     POST /api/ice  {party, id, key}     GET /health
// Settings of the Pages project: METERED_API_KEY (secret), METERED_DOMAIN (only if it isn't the one below), and a D1
// database as a binding (called DB). The tables make themselves. The key is only ever sent to Metered: it is in no
// answer, no page, no log line and no error text.
const DOMAIN = 'borrowed-light.metered.live', SEATS = 8, ALL = 160, GRACE = 15000;
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const HEAD = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'permissions-policy': 'camera=(), microphone=(), geolocation=()', 'content-security-policy': "base-uri 'self'; object-src 'none'; frame-ancestors 'self'" };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...HEAD, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const no = (error, say, status) => json({ error, say }, status);

// Only clean introductions and clean addresses are passed on. Same text as in src/rtc.js (the test compares them).
  const isId = v => typeof v === 'string' && /^[0-9a-f]{12}$/.test(v), isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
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

// ---- settings: forgiving about capitals, spaces and what was pasted ----
const plain = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
function setting(env, name) { const k = typeof env[name] === 'string' ? name : Object.keys(env).find(k => typeof env[k] === 'string' && plain(k) === plain(name)); return k ? env[k].trim().replace(/^["']|["']$/g, '').trim() : ''; }
const db = env => env.DB && env.DB.prepare ? env.DB : Object.values(env).find(v => v && typeof v === 'object' && typeof v.prepare === 'function' && typeof v.batch === 'function');

// ---- TURN details from Metered ----
let kept = null; // only saves asking Metered again; every copy of this program may have its own
async function turn(env) {
  const now = Date.now(); let key = setting(env, 'METERED_API_KEY'); const url = key.match(/[?&]apiKey=([^&\s]+)/i); if (url) key = url[1];
  const host = (setting(env, 'METERED_DOMAIN') || DOMAIN).toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '');
  if (!key) return { state: 'nokey' };
  if (!/^[\w.~-]{8,200}$/.test(key)) return { state: 'wrong' };
  if (!/^[a-z0-9-]+\.metered\.(live|ca)$/.test(host)) return { state: 'host' }; // the key goes to Metered and nowhere else
  if (kept && kept.key === key && kept.host === host && now < kept.until) return kept;
  let state = 'down', servers = [];
  try {
    const r = await fetch('https://' + host + '/api/v1/turn/credentials?apiKey=' + encodeURIComponent(key), { headers: { accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(5000) });
    const text = await r.text();
    if ([400, 401, 403].includes(r.status)) state = 'wrong';
    else if (r.status === 404) state = 'host';
    else if (r.ok && text.length < 65536) {
      state = 'empty'; const j = JSON.parse(text);
      servers = cleanIce(isObj(j) && j.iceServers || j);
      if (JSON.stringify(servers).includes(key)) servers = [];
      if (servers.some(s => s.credential)) state = 'ok'; else servers = [];
    }
  } catch (e) { /* its text could hold the address with the key in it: say nothing of it */ }
  return kept = { key, host, state, servers, until: now + (state === 'ok' ? 600000 : 20000) };
}

// ---- the database ----
// seats: who is in which party. due: when we stop expecting them. box: how many letters they were sent. sent: their own last.
const TABLES = ['CREATE TABLE IF NOT EXISTS bl_seats (party TEXT NOT NULL, id TEXT NOT NULL, key TEXT NOT NULL, due INTEGER NOT NULL, box INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, iced INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (party, id)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS bl_mail (dest TEXT NOT NULL, n INTEGER NOT NULL, src TEXT NOT NULL, at INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (dest, n)) WITHOUT ROWID'];
async function batch(D, list) {
  const go = async () => (await D.batch(list.map(([sql, ...v]) => v.length ? D.prepare(sql).bind(...v) : D.prepare(sql)))).map(r => r.results || []);
  try { return await go(); } catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }
  await D.batch(TABLES.map(t => D.prepare(t))); return go();
}
const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
const isKey = v => typeof v === 'string' && /^[0-9a-f]{24}$/.test(v), num = (v, lo, hi) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : lo;
const MINE = 'EXISTS (SELECT 1 FROM bl_seats WHERE party = ?1 AND id = ?2 AND key = ?3)';

async function join(D, party, b) {
  const now = Date.now(), again = isId(b.id) && isKey(b.key);
  const [, , old] = await batch(D, [['DELETE FROM bl_seats WHERE due < ?1', now - 60000], ['DELETE FROM bl_mail WHERE at < ?1', now - 120000], ['SELECT id, key FROM bl_seats WHERE party = ?1', party]]);
  // Someone who lost the line for a moment gets their old place back.
  let { id, key } = b; const other = old.find(p => p.id === id); if (!again || other && other.key !== key) { id = hex(6); key = hex(12); }
  const [, , , all] = await batch(D, [
    ['DELETE FROM bl_mail WHERE dest = ?1', id + ' ' + party],
    ['INSERT INTO bl_seats (party, id, key, due) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM bl_seats WHERE party = ?1 AND due > ?5 AND id <> ?2) < ?6 AND (SELECT COUNT(*) FROM bl_seats) < ?7 ON CONFLICT (party, id) DO NOTHING', party, id, key, now + GRACE, now, SEATS, ALL],
    ['UPDATE bl_seats SET due = ?4, box = 0, sent = 0 WHERE party = ?1 AND id = ?2 AND key = ?3 AND (due > ?5 OR (SELECT COUNT(*) FROM bl_seats WHERE party = ?1 AND due > ?5) < ?6)', party, id, key, now + GRACE, now, SEATS],
    ['SELECT id, key, due FROM bl_seats WHERE party = ?1', party]]);
  const here = all.filter(p => p.due > now); if (!here.some(p => p.id === id && p.key === key)) return here.length >= SEATS ? no('full', 'That party already has 8 players. Pick another party name.', 409) : no('busy', 'Too many people are playing right now. Try again in a few minutes.', 503);
  return json({ you: id, key, who: here.map(p => p.id).filter(p => p !== id) });
}

async function look(D, party, b) {
  const now = Date.now(), got = num(b.got, 0, 1e9), due = now + num(b.next, 300, 30000) + GRACE, me = b.id + ' ' + party;
  const [all, mail] = await batch(D, [['SELECT id, key, due, sent FROM bl_seats WHERE party = ?1', party], ['SELECT n, src, body FROM bl_mail WHERE dest = ?1 AND n > ?2 ORDER BY n LIMIT 40', me, got],
    ...got ? [['DELETE FROM bl_mail WHERE dest = ?4 AND n <= ?5 AND ' + MINE, party, b.id, b.key, me, got]] : []]);
  const seat = all.find(p => p.id === b.id && p.key === b.key); if (!seat || seat.due <= now) return json({ again: 1 });
  const here = new Set(all.filter(p => p.due > now && p !== seat).map(p => p.id)), out = new Map(), o = num(b.o, 0, 1e9), jobs = [];
  if (o > seat.sent && Array.isArray(b.out)) for (const m of b.out.slice(0, 200)) { const s = Array.isArray(m) && here.has(m[0]) && cleanSignal(m[1]); if (s) out.set(m[0], [...out.get(m[0]) || [], s]); }
  for (const [to, list] of out) {
    jobs.push(['UPDATE bl_seats SET box = box + 1 WHERE party = ?1 AND id = ?2', party, to],
      ['INSERT INTO bl_mail (dest, n, src, at, body) SELECT ?3, box, ?4, ?5, ?6 FROM bl_seats WHERE party = ?1 AND id = ?2 AND (SELECT COUNT(*) FROM bl_mail WHERE dest = ?3) < 60', party, to, to + ' ' + party, b.id, now, JSON.stringify(list.slice(0, 60))]);
  }
  if (out.size || seat.due < due - 8000) jobs.push(['UPDATE bl_seats SET due = ?3, sent = ?4 WHERE party = ?1 AND id = ?2', party, b.id, Math.max(due, seat.due), Math.max(o, seat.sent)]);
  if (jobs.length) await batch(D, jobs);
  return json({ who: [...here], n: mail.length ? mail[mail.length - 1].n : got, mail: mail.map(m => [m.src, JSON.parse(m.body)]) });
}

async function leave(D, party, b) {
  await batch(D, [['DELETE FROM bl_mail WHERE dest = ?4 AND ' + MINE, party, b.id, b.key, b.id + ' ' + party], ['DELETE FROM bl_seats WHERE party = ?1 AND id = ?2 AND key = ?3', party, b.id, b.key]]);
  return json({ ok: 1 });
}

// Only for someone who sits in a party, at most every 20 seconds each.
async function ice(D, env, party, b) {
  const now = Date.now(), [r] = await batch(D, [['UPDATE bl_seats SET iced = ?4 WHERE party = ?1 AND id = ?2 AND key = ?3 AND due > ?4 AND iced < ?5 RETURNING id', party, b.id, b.key, now, now - 20000]]);
  if (!r.length) return no('wait', 'Join a party first, then ask at most every 20 seconds.', 429);
  const t = await turn(env); return json({ iceServers: [...STUN, ...t.state === 'ok' ? t.servers : []], turn: t.state === 'ok' });
}

async function api(q, env, path) {
  const at = new URL(q.url), from = q.headers.get('origin'), site = q.headers.get('sec-fetch-site');
  if (q.method !== 'POST') return no('method', 'This address is for the game itself.', 405);
  if (from ? from !== at.origin : site !== 'same-origin') return no('origin', 'Only the game page itself may ask here.', 403);
  if (+q.headers.get('content-length') > 200000) return no('size', 'Too long.', 413);
  let b; try { const t = await q.text(); b = t.length <= 200000 && JSON.parse(t); } catch (e) { /* below */ }
  if (!isObj(b)) return no('bad', 'That was not understood.', 400);
  const D = db(env); if (!D) return no('nodb', "This game isn't fully set up yet: its database isn't connected. Whoever put it online can open /health to see what to do.", 503);
  const party = String(b.party || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 24).toLowerCase() || 'main', seated = isId(b.id) && isKey(b.key);
  try {
    if (path === '/api/party' && b.op === 'join') return await join(D, party, b);
    if (!seated) return no('bad', 'That was not understood.', 400);
    if (path === '/api/ice') return await ice(D, env, party, b);
    if (b.op === 'look') return await look(D, party, b);
    if (b.op === 'leave') return await leave(D, party, b);
    return no('bad', 'That was not understood.', 400);
  } catch (e) { return no('db', "The game's database didn't answer. If many people played today, its free daily allowance may be used up. It fills up again at midnight UTC.", 503); }
}

// ---- /health: what works and what doesn't, in plain words ----
const AGAIN = ' Did you add it already? Then upload the zip once more: a new setting only counts from the next upload on.';
const TURN = {
  ok: ['TURN key found and working.', 'Metered accepts your key and gave the relay details.'],
  nokey: ['TURN key not found.', 'In Cloudflare, open your project, then Settings, then Variables and Secrets. Add a secret named METERED_API_KEY with the API key of your TURN credential from Metered.' + AGAIN],
  wrong: ['The TURN key is wrong.', 'Metered does not accept it. Copy the API key again in Metered (TURN Server, then Credentials; it is not the "Secret key" from the Developers page), replace METERED_API_KEY in Cloudflare, and upload the zip once more.'],
  host: ['Metered does not know this address.', 'Your key was found, but the address of your Metered app looks wrong. Add a plain variable METERED_DOMAIN, for example ' + DOMAIN + ', and upload the zip once more.'],
  empty: ['Metered gave no relay details.', 'The key was accepted, but the answer held no TURN server. Check in Metered that the credential still exists and is switched on.'],
  down: ['Metered did not answer.', 'Your key was found, but Metered could not be reached just now. Reload this page in a minute.']
};
async function health(env) {
  let base = ['Database not connected.', 'In Cloudflare, make a D1 database, then open your project, Settings, Bindings, Add, D1 database bindings. Variable name: DB.' + AGAIN], good = false; const D = db(env);
  if (D) try { await batch(D, [['SELECT COUNT(*) AS n FROM bl_seats']]); good = true; base = ['Database connected and working.', 'Players can find each other.']; } catch (e) { base = ['Database not answering.', 'It is connected, but it gave an error. Reload this page in a minute. If many people played today, the free daily allowance may be used up until midnight UTC.']; }
  const t = await turn(env), line = (id, ok, [a, b]) => `<li id="${id}" class="${ok ? 'ok' : 'no'}"><b>${a}</b><br>${b}</li>`;
  const page = `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Borrowed Light: is it working?</title>
<style>body{margin:0;background:#0e2a30;color:#fff4dc;font:18px/1.5 system-ui,sans-serif}main{max-width:36em;margin:auto;padding:24px 16px}ul{list-style:none;padding:0}li{background:#fff4dc;color:#1d2430;border-radius:14px;padding:14px 16px;margin:12px 0;border-left:10px solid #8a94a0}.ok{border-color:#1f8a5b}.no{border-color:#c8371b}a{color:#ffe2a0}</style>
<main><h1>Is it working?</h1><ul>${line('data', good, base)}${line('turn', t.state === 'ok', TURN[t.state])}<li id="relay"><b>Relay test</b><br><span>${good && t.state === 'ok' ? 'Trying to reach the relay from this device...' : 'This runs once the two points above are fine.'}</span></li></ul>
<p>${good && t.state !== 'ok' ? 'You can play already. Friends on strict networks (school, office, some phones) may not be able to connect until the TURN key works.' : ''}</p><p><a href="/">To the game</a></p></main>
${good && t.state === 'ok' ? '<script>(' + relayTest + ')()</script>' : ''}</html>`;
  return new Response(page, { headers: { ...HEAD, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
// Runs on the health page, in the browser: sits down in a party of its own, asks for the relay and sees whether it opens.
async function relayTest() {
  const box = document.getElementById('relay'), end = (ok, t) => { box.className = ok ? 'ok' : 'no'; box.querySelector('b').textContent = ok ? 'The relay works from this device.' : 'The relay did not open from this device.'; box.querySelector('span').textContent = t; };
  const ask = async (path, o) => (await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) })).json();
  const party = 'health ' + Math.random().toString(36).slice(2, 12); let me;
  try {
    me = await ask('/api/party', { op: 'join', party }); const i = await ask('/api/ice', { party, id: me.you, key: me.key });
    const pc = new RTCPeerConnection({ iceServers: i.iceServers, iceTransportPolicy: 'relay' });
    const ok = await new Promise(r => { setTimeout(r, 12000, false); pc.onicecandidate = e => { if (e.candidate && / typ relay /.test(e.candidate.candidate)) r(true); }; pc.createDataChannel('t'); pc.createOffer().then(o => pc.setLocalDescription(o)); });
    pc.close(); end(ok, ok ? 'Friends on strict networks can join too.' : 'Try again from another network. If it never works, check in Metered that the credential is on and that this month\'s free amount is not used up.');
  } catch (e) { end(false, 'The test could not run in this browser. Try another one.'); }
  if (me && me.you) ask('/api/party', { op: 'leave', party, id: me.you, key: me.key }).catch(() => {});
}

export default {
  async fetch(q, env) {
    const path = new URL(q.url).pathname;
    if (path === '/api/party' || path === '/api/ice') return api(q, env, path);
    if (path === '/health' || path === '/health/') return health(env);
    if (path.startsWith('/api/') || path.startsWith('/_')) return new Response('Not here', { status: 404, headers: HEAD });
    const a = await env.ASSETS.fetch(q), r = new Response(a.body, a);
    for (const k in HEAD) if (!r.headers.has(k)) r.headers.set(k, HEAD[k]);
    return r;
  }
};
