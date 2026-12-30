/* v177 Help: A message is a docs row of the person who sent it (coll 'help'), so "Download my data" has it and deleting the account
   removes it. 'help' is not in COLLS, so the general /api/c and /api/d routes can't read or write these.
     GET  /api/help          my own messages, newest first
     POST /api/help          {id, topic, text, email}: email is optional, for a reply (v178). everyone's messages; {user, id, read}
   v178: never write it in the code. Without them messages are only kept here. The message is saved first, so a
   failed email loses nothing */
import { readBody, json, bad } from './duel.js';

export const TOPICS = ['question', 'problem', 'idea'], TEXT_MAX = 2000, FROM = 'pikadex@example.com';
const MID = /^[a-z0-9]{10,32}$/, WHO = "docs.user IN (SELECT id FROM users UNION SELECT 'owner') AND coll = 'help'";   // by user, so the index is used and not a read of every row
const EMAIL = /^[^\s@<>"(),:;\\[\]\x00-\x1f]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/i, ABOUT = { question: 'a question', problem: 'a problem', idea: 'an idea' };
const parse = t => { try { return JSON.parse(t); } catch { return {}; } };
const device = ua => /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac or iPad' : '';
const out = r => { const d = parse(r.data); return { id: r.id, topic: d.topic, text: d.text, at: d.at, read: !!d.read }; };

// What was typed can't add a header or any HTML
export function helpMail(to, name, d) {
  const who = String(name).replace(/[\x00-\x1f<>"]+/g, ' ').trim().slice(0, 60) || 'someone';
  return { to, from: { email: FROM, name: 'Pikadex' }, subject: `Pikadex: ${ABOUT[d.topic]} from ${who}`, ...(d.email ? { replyTo: d.email } : {}),
    text: `${d.text}\n\n--\nFrom ${who} on the Pikadex Help page${d.device ? ', on ' + d.device : ''}.\n${d.email ? `Press Reply to write back to ${d.email}. They will see your email address.` : 'They didn’t leave an email address, so Reply won’t reach them.'}\nAll messages: https://pikadex.example.com/#help\n` };
}
export async function helpSend(env, me, id, d) {
  let sent = true;
  try { await env.EMAIL.send(helpMail(env.HELP_TO, me.name || me.id, d)); } catch (e) { sent = false; console.error('help email', e && (e.code || e.name)); }   // never the message or an address in the log
  await env.DB.prepare("UPDATE docs SET data = json_set(data, '$.mailed', json(?)) WHERE user = ? AND coll = 'help' AND id = ?").bind(String(sent), me.id, id).run();
  return sent;
}
export async function helpApi(req, env, me, cap, later) {
  if (req.method === 'GET') {
    const { results } = await env.DB.prepare("SELECT id, data FROM docs WHERE user = ? AND coll = 'help'").bind(me.id).all();
    return json({ mine: results.map(out).sort((a, b) => b.at - a.at).slice(0, 20) });
  }
  if (req.method !== 'POST') return json({ error: 'not_found' }, 404);
  const b = await readBody(req), text = b && typeof b.text === 'string' ? b.text.replace(/\r\n?/g, '\n').trim() : '';
  if (!b || typeof b.id !== 'string' || !MID.test(b.id) || !TOPICS.includes(b.topic)) return bad('That message didn’t come through. Reload the page and try again.');
  if (!text) return bad('Write a few words first.');
  if (text.length > TEXT_MAX) return bad(`Keep it under ${TEXT_MAX} characters.`);
  const email = b.email === undefined ? '' : typeof b.email === 'string' ? b.email.trim() : null;
  if (email === null || (email && (email.length > 254 || !EMAIL.test(email)))) return bad('That email address doesn’t look right. Check it, or leave it empty.');
  const had = await env.DB.prepare("SELECT id, data FROM docs WHERE user = ? AND coll = 'help' AND id = ?").bind(me.id, b.id).first();
  if (had) return json({ ok: true, again: true, sent: out(had) });
  const capped = await cap(); if (capped) return capped;
  const at = Date.now(), d = { topic: b.topic, text, ...(email ? { email } : {}), at, device: device(req.headers.get('User-Agent') || ''), read: false }, data = JSON.stringify(d);
  const put = await env.DB.prepare("INSERT INTO docs (user, coll, id, data, updated) VALUES (?, 'help', ?, ?, ?) ON CONFLICT(user, coll, id) DO NOTHING").bind(me.id, b.id, data, at).run();
  if (put.meta.changes && env.EMAIL && env.HELP_TO) later(helpSend(env, me, b.id, d));
  return json({ ok: true, sent: out({ id: b.id, data }) });
}
// the caller has checked that this is the admin
export async function helpAdmin(req, env, url) {
  if (req.method === 'GET') {
    if (url.searchParams.get('n')) return json({ unread: (await env.DB.prepare(`SELECT COUNT(*) AS n FROM docs WHERE ${WHO} AND json_extract(data, '$.read') = 0`).first()).n });
    const { results } = await env.DB.prepare(`SELECT docs.user, docs.id, docs.data, (SELECT name FROM users WHERE id = docs.user) AS name FROM docs WHERE ${WHO} ORDER BY json_extract(data, '$.read'), updated DESC LIMIT 200`).all();
    return json({ all: results.map(r => ({ ...out(r), user: r.user, name: r.name || r.user, device: parse(r.data).device || '', email: parse(r.data).email || '', mailed: parse(r.data).mailed })) });
  }
  if (req.method !== 'POST') return json({ error: 'not_found' }, 404);
  const b = await readBody(req);
  if (!b || typeof b.user !== 'string' || typeof b.id !== 'string' || !MID.test(b.id) || typeof b.read !== 'boolean') return bad('Bad request.');
  // `updated` stays as it is: the list is in the order the messages came in
  const r = await env.DB.prepare("UPDATE docs SET data = json_set(data, '$.read', json(?)) WHERE user = ? AND coll = 'help' AND id = ?").bind(b.read ? 'true' : 'false', b.user, b.id).run();
  return r.meta.changes ? json({ ok: true }) : json({ error: 'not_found' }, 404);
}
