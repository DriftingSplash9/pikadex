// v177 Help:
// node tools/test/help-check.mjs http://127.0.0.1:8861 "<test admin passphrase>"
// A message reaches the admin with the right name; nobody else can read or mark it; sending twice keeps one; bad input is refused;
// v178: each one is emailed (wrangler dev only pretends to send: nothing leaves this computer), and a failed email loses nothing.
// the daily limit holds; the general routes can't touch messages; the download has them and deleting the account removes them. Exits 1 on any failure.
import { helpMail, helpSend } from '../../src/help.js';
const BASE = process.argv[2] || 'http://127.0.0.1:8861', TPASS = process.argv[3];
if (!TPASS || /example\.com/.test(BASE)) { console.log('usage: local base URL and test passphrase; never the live site'); process.exit(2); }
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const login = async (u, p) => { const r = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ u, p }) }), m = (r.headers.get('set-cookie') || '').match(/s=([^;]*)/); return r.status === 303 && m && m[1] ? 's=' + m[1] : null; };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
const req = async (ck, method, p, body, h = { 'X-Req': '1' }) => { const r = await fetch(BASE + p, { method, redirect: 'manual', headers: { 'Content-Type': 'application/json', 'User-Agent': UA, ...h, Cookie: ck || '' }, body: body === undefined ? undefined : JSON.stringify(body) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; };
const tag = Date.now().toString(36).slice(-4), P1 = 'zzhelp' + tag, P2 = 'zzhelpb' + tag, PW = 'help check pass ' + tag, id = n => 'zzmsg' + tag + String(n).padStart(4, '0');
const A = await login('', TPASS); ok(!!A, 'admin signs in');
for (const n of [P1, P2]) ok((await req(A, 'POST', '/api/admin/users', { name: n, pass: PW })).s === 200, 'admin adds ' + n);
const K1 = await login(P1, PW), K2 = await login(P2, PW); ok(K1 && K2, 'both members sign in');
const all = async () => (await req(A, 'GET', '/api/admin/help')).j.all.filter(m => [P1, P2].includes(m.user)), unread = async () => (await req(A, 'GET', '/api/admin/help?n=1')).j.unread, un0 = await unread();

const TXT = 'Hi <b>there</b>\r\n"it\'s" broken 😀', s1 = await req(K1, 'POST', '/api/help', { id: id(1), topic: 'problem', text: '  ' + TXT + '  ', user: 'owner', read: true, email: ' zz@example.com ' });
ok(s1.s === 200 && s1.j.sent.text === TXT.replace('\r\n', '\n') && s1.j.sent.read === false, 'a member sends a message; it is kept as written, and unread whatever the page claims');
const a1 = await all(); ok(a1.length === 1 && a1[0].user === P1 && a1[0].name.toLowerCase() === P1 && a1[0].topic === 'problem' && a1[0].device === 'iPhone', 'the admin sees it with the sender’s name and device');
ok(await unread() === un0 + 1, 'and one more is waiting');
let ml; for (let i = 0; i < 20 && !(ml = (await all())[0]).mailed; i++) await new Promise(r => setTimeout(r, 250));
ok(ml.mailed === true && ml.email === 'zz@example.com', 'it was emailed to the owner, and their list has the address to reply to'); ok(!/example\.com/.test((await req(K1, 'GET', '/api/help')).t + s1.t), 'the address isn’t sent back to the page');
const m1 = helpMail('a@b.ca', 'Bad\r\nBcc: x@y.z', { topic: 'idea', text: 'Hi <b>', email: 'zz@example.com', device: 'iPhone' }), m2 = helpMail('a@b.ca', 'Zz', { topic: 'problem', text: 'x' });
ok(m1.replyTo === 'zz@example.com' && !/[\r\n]/.test(m1.subject) && !m1.html && m1.text.startsWith('Hi <b>') && m1.to === 'a@b.ca', 'Reply goes to the sender; a name can’t add a line to the subject; plain text only');
ok(!('replyTo' in m2) && /didn’t leave/.test(m2.text), 'with no address the email says so');
let wrote = null; const err = console.error, seen = []; console.error = (...a) => seen.push(a.join(' '));
const fake = { HELP_TO: 'a@b.ca', EMAIL: { send: async () => { throw Object.assign(new Error('zz@example.com refused'), { code: 'E_X' }); } }, DB: { prepare: () => ({ bind: (...a) => ({ run: async () => { wrote = a; } }) }) } };
const r0 = await helpSend(fake, { id: 'zz', name: 'Zz' }, id(9), { topic: 'idea', text: 'secret words', email: 'zz@example.com' }); console.error = err;
ok(r0 === false && wrote[0] === 'false' && !/@|secret/.test(seen.join()), 'a failed email is marked, and the log has no address or words');
const s2 = await req(K1, 'POST', '/api/help', { id: id(1), topic: 'idea', text: 'something else' }); ok(s2.s === 200 && s2.j.again && (await all()).length === 1 && (await all())[0].topic === 'problem', 'the same message sent again is kept once');
ok((await req(K2, 'GET', '/api/help')).j.mine.length === 0 && (await req(K1, 'GET', '/api/help')).j.mine.length === 1, 'people see only their own messages');
for (const [m, p, b] of [['GET', '/api/admin/help'], ['GET', '/api/admin/help?n=1'], ['POST', '/api/admin/help', { user: P1, id: id(1), read: true }]]) ok((await req(K2, m, p, b)).s === 403, `a member can’t ${m} ${p}`);
for (const [m, p, b] of [['GET', '/api/c/help'], ['GET', '/api/d/help/' + id(1)], ['PUT', '/api/d/help/' + id(1), { text: 'x' }], ['DELETE', '/api/d/help/' + id(1)]]) ok((await req(K1, m, p, b)).s === 404, `the general routes know nothing of messages: ${m} ${p.slice(0, 11)}`);
for (const [b, why] of [[{ id: id(2), topic: 'idea', text: '  \n ' }, 'an empty message'], [{ id: id(2), topic: 'idea', text: 'x'.repeat(2001) }, 'one that is too long'], [{ id: id(2), topic: 'spam', text: 'x' }, 'an unknown topic'], [{ id: "a' OR 1", topic: 'idea', text: 'x' }, 'a bad id'], [{ id: ['zzzzzzzzzzzz'], topic: 'idea', text: 'x' }, 'an id that is not text'], [{ id: id(2), topic: 'idea', text: { a: 1 } }, 'a message that is not text'], [{ id: id(2), topic: 'idea', text: 'x', email: 'nope' }, 'an address that isn’t one'], [{ id: id(2), topic: 'idea', text: 'x', email: 'a@b.ca\r\nBcc: c@d.ca' }, 'an address with a second line'], [{ id: id(2), topic: 'idea', text: 'x', email: 'a@b.ca,c@d.ca' }, 'two addresses'], [{ id: id(2), topic: 'idea', text: 'x', email: ['a@b.ca'] }, 'an address that is not text'], [[], 'a list']]) ok((await req(K1, 'POST', '/api/help', b)).s === 400, 'refuses ' + why);
ok((await req(K1, 'POST', '/api/help', { id: id(2), topic: 'idea', text: 'x' }, {})).s === 400, 'refuses a request without the site’s own header');
ok((await req('', 'POST', '/api/help', { id: id(2), topic: 'idea', text: 'x' })).s !== 200 && (await req('', 'GET', '/api/admin/help')).s !== 200, 'refuses someone signed out');
ok((await all()).length === 1, 'and none of those left anything behind');

ok((await req(A, 'POST', '/api/admin/help', { user: P1, id: id(1), read: true })).s === 200 && (await all())[0].read === true && await unread() === un0, 'the admin marks it read');
ok((await req(K1, 'GET', '/api/help')).j.mine[0].read === true && (await all())[0].text === TXT.replace('\r\n', '\n'), 'the sender sees that, and the words are the same');
ok((await req(A, 'POST', '/api/admin/help', { user: P1, id: id(1), read: false })).s === 200 && await unread() === un0 + 1, 'and as new again');
ok((await req(A, 'POST', '/api/admin/help', { user: P2, id: id(1), read: true })).s === 404 && (await req(A, 'POST', '/api/admin/help', { user: P1, id: id(1), read: 'yes' })).s === 400, 'a message that isn’t there can’t be marked');

const many = []; for (let i = 0; i < 10; i++) many.push((await req(K1, 'POST', '/api/help', { id: id(100 + i), topic: 'question', text: 'n' + i })));
ok(many.slice(0, 9).every(r => r.s === 200) && many[9].s === 429 && /tomorrow/.test(many[9].j.detail), 'ten a day, then a plain message; a repeat didn’t count');
ok((await req(K2, 'POST', '/api/help', { id: id(1), topic: 'idea', text: 'mine' })).s === 200 && (await all()).filter(m => m.id === id(1)).length === 2, 'someone else can still write, even with the same id');
const ex = (await req(K1, 'GET', '/api/me/export')).j; ok(Object.keys(ex.data.help || {}).length === 10, 'Download my data has the messages');
const me1 = await req(K1, 'POST', '/api/me/delete', { name: P1, current: PW }); ok(me1.s === 200, 'the member deletes the account (' + me1.s + ' ' + (me1.j && me1.j.error || '') + ')');
ok((await all()).every(m => m.user === P2), 'their messages go with it');
ok((await req(A, 'POST', '/api/admin/users', { name: P1, pass: PW })).s === 200, 'the name is used again'); const K3 = await login(P1, PW);
ok(K3 && (await req(K3, 'GET', '/api/help')).j.mine.length === 0 && (await req(K3, 'POST', '/api/help', { id: id(3), topic: 'idea', text: 'new' })).s === 200, 'and starts with no messages and a fresh daily limit');
ok(!/@/.test((await req(K1, 'GET', '/api/help')).t + (await req(K2, 'GET', '/api/help')).t), 'no email address in what a member gets');
console.log(bad ? `help-check: ${bad} failed` : 'help-check: all passed'); process.exit(bad ? 1 : 0);
