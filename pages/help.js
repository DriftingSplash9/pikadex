/* v177 Help:
   v178:
   TO CHANGE A QUESTION, change HELP: [heading, [[id, question, answer in HTML], ...]]. The id keeps an open answer open after Back. */
const HELP = [
  ['Your real cards', [
    ['add', 'How do I add my cards?', `<p>There are three ways, all under <b>Add</b>:</p><ul><li><b>Press +.</b> Open a set from <a href="#sets">Cards</a> and press + beside each card you have. Each finish has its own count.</li><li><b>Take a photo.</b> <a href="#snap">Snap</a> reads one card, a few loose cards or a whole binder page. Check the finishes before you add them: a photo can’t always show them.</li><li><b>Type the numbers.</b> <a href="#addnum">Type numbers</a> takes a list like <code>4, 7, 12x2, 20-25</code>. A letter after the number picks the finish, so <code>15r</code> is a reverse holo.</li></ul>`],
    ['import', 'Can I bring in a list from another app?', '<p>Yes. Export your collection from that app as a CSV file, then choose it on <a href="#import">Import cards</a>. You see every change before anything is saved, along with any rows that couldn’t be matched, and you can undo it afterwards.</p><p>It was tested with real lists from Collectr, TCGplayer, TCG Collector, PriceCharting and Sorted. A spreadsheet of your own works too if each row has a card name, number and set.</p>'],
    ['wrong', 'I added the wrong card. How do I take it off?', '<p>Open its set, find the card and press − until the count is right.</p>'],
    ['find', 'How do I find one card?', '<p>Press the 🔍 at the top and type a name, a number or a set. It finds sealed boxes and packs too.</p>'],
    ['missing', 'Which cards am I missing?', '<p>Open a set and choose <b>Missing</b>. You can put every missing card on your Want list in one press, or print the list to take to a shop. <a href="#closest">Closest to complete</a> shows which set is nearest to done.</p>'],
    ['doubles', 'Where are my doubles?', '<p><a href="#duplicates">My duplicates</a> lists every card you have two or more of in the same finish, and what the extra copies are worth.</p>'],
  ]],
  ['Prices', [
    ['where', 'Where do the prices come from?', '<p>Card prices are TCGplayer market prices, read once a day. They are a guide, and a shop will usually offer you less.</p><p>If a card shows no price, there wasn’t one to read.</p>'],
    ['cad', 'Can I see Canadian dollars?', '<p>Yes. Switch between US$ and CA$ in the Menu. Canadian amounts use the Bank of Canada’s daily rate.</p>'],
    ['trend', 'Is a card going up or down?', '<p>Tap the card: its price and a chart are together, for the finish you tapped. The <a href="#collection">whole collection</a> and every set page show the change over 30 days, and Home shows the value of everything over time with the week’s biggest changes.</p><p>A card gets its first daily price the day after you add it. Until then it says there is no history yet.</p>'],
    ['hide', 'Can I hide what my cards are worth?', '<p>Yes. <b>Hide prices</b> in the Menu takes the amounts off the screen. Press it again to bring them back.</p>'],
  ]],
  ['Packs and game money', [
    ['money', 'Does the game cost real money?', '<p>No. Packs, grading and prizes all use game money, and it can’t be bought or cashed out. New players start with $50,000.</p>'],
    ['more', 'How do I get more game money?', '<p>Claim your daily prize on <b>Home</b> or in <a href="/packs#game">Ripparoo</a>. It starts at $10,000 and climbs to $100,000 when you come back five days in a row. Miss a day and it starts over. You can also sell cards you pulled: <b>Sell my doubles</b> in <a href="/packs#vbinder">Virtual Collections</a> keeps one of each.</p>'],
    ['mixed', 'Do virtual cards mix with my real ones?', '<p>No. Cards you pull go to your Virtual Collections. Your real binder only changes when you change it.</p>'],
    ['closed', 'The page closed while I was opening a pack. Are my cards gone?', '<p>No. The cards in that pack are kept. Open <a href="/packs#vbinder">Virtual Collections</a> and they’ll be there.</p>'],
  ]],
  ['Battle and trading', [
    ['learn', 'I’ve never played the card game. Where do I start?', '<p>Read <a href="/battle#howto">How to play</a>, then start a <b>Learner</b> game in <a href="/battle">Battle</a>. It has smaller decks and shorter games, and the coach suggests what to do. You can turn the coach down or off.</p>'],
    ['friend', 'Can I play or trade with someone I know?', '<p>Yes, if they have a Pikadex account. <a href="/battle">Battle</a> has online matches. The <a href="/trade">Trade Counter</a> swaps virtual cards on the spot and helps you plan swaps of real ones.</p>'],
    ['invite', 'How does someone get an account?', '<p>Pikadex is by invitation. Ask the owner for an invite code. Each code works once.</p>'],
  ]],
  ['Your account', [
    ['who', 'Who can see my cards?', '<p>Other people only see what you share: your binder’s card counts with those you allow in <a href="#compare">Compare binders</a>, and what you put out at the <a href="/trade">Trade Counter</a>. Both are off until you turn them on.</p><p>The owner runs the site. They can see totals for each account, such as how many cards are in it and its game money.</p>'],
    ['pass', 'I forgot my passphrase.', '<p>Ask the owner to set a new one. Nobody can read the old one, not even them. Once you’re in, change it in <a href="/account">My account</a>.</p>'],
    ['data', 'Can I get a copy of my data, or delete my account?', '<p>Both are in <a href="/account">My account</a>. Deleting is for good.</p><p>To put a copy back, choose the zip file on <a href="#import">Import cards</a>. It brings back your cards, Want list, sealed products and card photos, but not game money, virtual cards, trades or battles.</p>'],
    ['read', 'The text is small, or the background is distracting.', '<p>The Menu has <b>Text size</b>, <b>Plain background</b> and <b>Still screen</b>. It can also hide the header for more room: the clip at the top brings it back.</p>'],
  ]],
];
const HLP_TOPICS = [['question', 'A question'], ['problem', 'A problem'], ['idea', 'An idea']], HLP_MAX = 2000, HLP_DRAFT = () => LSK('ppb-helpdraft');
const hlp = {open: new Set(), d: {topic: 'question', text: '', email: '', id: ''}, mine: null, all: null, busy: false, say: '', bad: false, err: ''};
const hlpId = () => Date.now().toString(36) + [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(36).padStart(2, '0')).join('');
const hlpWhen = t => new Date(t).toLocaleString(undefined, {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
const hlpTopic = t => (HLP_TOPICS.find(x => x[0] === t) || ['', 'Message'])[1];
function hlpSave(){ try { if (hlp.d.text || hlp.d.email) localStorage.setItem(HLP_DRAFT(), JSON.stringify(hlp.d)); else localStorage.removeItem(HLP_DRAFT()); } catch { /* private browsing: the words are still on the page */ } }
async function hlpCall(path, body){
  const r = await fetch(path, {method: body ? 'POST' : 'GET', headers: {'Content-Type': 'application/json', 'X-Req': '1'}, body: body && JSON.stringify(body), credentials: 'same-origin', cache: 'no-store'});
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error('help'), {detail: j.detail}); return j;
}
function renderHelp(){
  if ($('#hlpform')) return;   // already here: saved cards arriving in the background must not disturb someone who is typing
  try { const o = JSON.parse((history.state || {}).hlp || '[]'); hlp.open = new Set(Array.isArray(o) ? o : []); } catch { hlp.open = new Set(); }
  try { const d = JSON.parse(localStorage.getItem(HLP_DRAFT()) || 'null'); if (d && typeof d.text === 'string') hlp.d = {topic: hlpTopic(d.topic) === 'Message' ? 'question' : d.topic, text: d.text.slice(0, HLP_MAX), email: String(d.email || '').slice(0, 254), id: String(d.id || '')}; } catch { /* no draft */ }
  hlp.say = ''; hlp.bad = false;
  $('#main').innerHTML = `<div class="hlp"><h1>Help</h1>
    <div class="hlp-top"><button type="button" class="btn" id="tourbtn">Show me around</button><button type="button" class="btn ghost" id="hlpgo">Write to the owner</button></div>
    ${ME.role === 'admin' ? '<section class="hlp-p" id="hlpall" aria-label="Messages from members"></section>' : ''}
    <div class="hlp-qs">${HELP.map(([h, qs]) => `<section class="hlp-p"><h2>${h}</h2>${qs.map(([id, q, a]) => `<details data-hlp="${id}"${hlp.open.has(id) ? ' open' : ''}><summary>${q}</summary><div>${a}</div></details>`).join('')}</section>`).join('')}</div>
    <section class="hlp-p" id="hlpwrite"><h2 id="hlpwh" tabindex="-1">Write to the owner</h2><form class="hlp-form" id="hlpform" novalidate>
      <div class="seg" role="group" aria-label="What is it about?">${HLP_TOPICS.map(([v, l]) => `<button type="button" data-hlptopic="${v}" aria-pressed="${v === hlp.d.topic}">${l}</button>`).join('')}</div>
      <label for="hlptext">Your message</label><textarea id="hlptext" rows="6" maxlength="${HLP_MAX}" aria-describedby="hlpnote">${esc(hlp.d.text)}</textarea>
      <label for="hlpmail">Your email address, if you’d like a reply</label><input id="hlpmail" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="254" aria-describedby="hlpnote">
      <p class="hint" id="hlpnote">The owner gets your name, your message and the kind of device you’re on. He writes back by email, so leave your address if you want an answer. Other members can’t see it.</p>
      <div class="hlp-send"><button type="submit" class="btn" id="hlpsend">Send</button><span id="hlpsay" role="status"></span></div></form><div id="hlpmine"></div></section></div>`;
  $('#hlpmail').value = hlp.d.email; hlpDraw(); hlpLoad();
}
function hlpDraw(){
  const b = $('#hlpsend'), s = $('#hlpsay'), m = $('#hlpmine'), a = $('#hlpall'); if (!b) return;
  b.disabled = hlp.busy; b.textContent = hlp.busy ? 'Sending…' : 'Send'; s.textContent = hlp.say; s.classList.toggle('bad', hlp.bad);
  m.innerHTML = hlp.mine && hlp.mine.length ? `<h3>Messages you sent</h3><ul class="hlp-msgs">${hlp.mine.map(x => `<li><p class="hlp-meta"><b>${hlpTopic(x.topic)}</b> ${hlpWhen(x.at)} · ${x.read ? 'Read' : 'Sent'}</p><p class="hlp-text">${esc(x.text)}</p></li>`).join('')}</ul>` : '';
  if (a) a.innerHTML = `<h2>Messages</h2>${hlp.err ? `<p class="hlp-none">${hlp.err}</p>` : !hlp.all ? '<p class="hlp-none">Loading messages…</p>' : !hlp.all.length ? '<p class="hlp-none">No messages yet. When someone writes to you from this page, it shows here.</p>'
    : `<ul class="hlp-msgs">${hlp.all.map((x, i) => `<li class="${x.read ? '' : 'new'}"><p class="hlp-meta"><b>${esc(x.name)}</b> ${hlpTopic(x.topic)} · ${hlpWhen(x.at)}${x.device ? ' · ' + esc(x.device) : ''}${x.mailed === false ? ' · Not emailed to you' : ''}</p><p class="hlp-text">${esc(x.text)}</p>${x.email ? `<p class="hlp-reply"><a href="mailto:${esc(encodeURIComponent(x.email).replace('%40', '@'))}?subject=${encodeURIComponent('Your message on Pikadex')}">Reply to ${esc(x.email)}</a></p>` : ''}<button type="button" class="want" data-hlpread="${i}">${x.read ? 'Mark as new' : 'Mark as read'}</button></li>`).join('')}</ul>`}`;
}
async function hlpLoad(){
  const mine = hlpCall('/api/help').then(j => { hlp.mine = j.mine; }).catch(() => { /* only a record of what was sent: the form works without it */ });
  const all = ME.role === 'admin' && hlpCall('/api/admin/help').then(j => { hlp.all = j.all; hlp.err = ''; helpDot(j.all.filter(x => !x.read).length); }).catch(() => { hlp.err = 'Couldn’t load the messages. Reload to try again.'; });
  await Promise.all([mine, all]); hlpDraw();
}
async function hlpSend(){
  if (hlp.busy) return; const t = $('#hlptext'), m = $('#hlpmail'); hlp.d.text = t.value; hlp.d.email = m.value.trim();
  if (!t.value.trim()){ hlp.say = 'Write a few words first.'; hlp.bad = true; hlpDraw(); t.focus(); return; }
  if (!m.checkValidity()){ hlp.say = 'That email address doesn’t look right. Check it, or leave it empty.'; hlp.bad = true; hlpDraw(); m.focus(); return; }
  if (!hlp.d.id) hlp.d.id = hlpId();   // kept with the draft until it's sent, so trying again can't send it twice
  hlpSave(); hlp.busy = true; hlp.say = ''; hlp.bad = false; hlpDraw(); const sent = {...hlp.d};
  try {
    const j = await hlpCall('/api/help', {id: sent.id, topic: sent.topic, text: sent.text, email: sent.email}); hlp.mine = [j.sent, ...(hlp.mine || []).filter(x => x.id !== j.sent.id)];
    const now = $('#hlptext'), more = hlp.d.text !== sent.text;   // words typed while it was sending stay
    hlp.d = {topic: hlp.d.topic, text: more ? hlp.d.text : '', email: hlp.d.email, id: ''}; if (now && !more) now.value = ''; hlpSave(); hlp.say = 'Sent. Thank you!';
  } catch (e) { hlp.bad = true; hlp.say = e.detail || 'That didn’t send. Your message is still here, so try again in a moment.'; }
  hlp.busy = false; hlpDraw(); if (!hlp.bad && ME.role === 'admin') hlpLoad();
}
document.addEventListener('submit', e => { if (e.target.id === 'hlpform'){ e.preventDefault(); hlpSend(); } });
document.addEventListener('input', e => { const k = {hlptext: 'text', hlpmail: 'email'}[e.target.id]; if (!k) return; if (!hlp.busy) hlp.d.id = ''; hlp.d[k] = e.target.value; hlpSave(); if (hlp.say && !hlp.busy){ hlp.say = ''; hlp.bad = false; hlpDraw(); } });
document.addEventListener('toggle', e => {
  const d = e.target; if (!d.matches || !d.matches('[data-hlp]') || location.hash !== '#help') return; const id = d.dataset.hlp; if (d.open === hlp.open.has(id)) return;
  if (d.open) hlp.open.add(id); else hlp.open.delete(id);
  try { history.replaceState({...(history.state || {}), hlp: JSON.stringify([...hlp.open])}, ''); } catch { /* Safari allows only so many a minute */ }
}, true);
document.addEventListener('click', async e => {
  if (view.name !== 'help') return; const t = e.target, topic = t.closest('[data-hlptopic]'), rd = t.closest('[data-hlpread]');
  if (t.closest('#hlpgo')){ $('#hlpwrite').scrollIntoView({block: 'start'}); $('#hlpwh').focus({preventScroll: true}); }
  else if (topic){ hlp.d.topic = topic.dataset.hlptopic; if (!hlp.busy) hlp.d.id = ''; hlpSave(); document.querySelectorAll('[data-hlptopic]').forEach(b => b.setAttribute('aria-pressed', String(b === topic))); }
  else if (rd){
    const i = +rd.dataset.hlpread, x = hlp.all[i]; rd.disabled = true;
    try { await hlpCall('/api/admin/help', {user: x.user, id: x.id, read: !x.read}); x.read = !x.read; helpDot(hlp.all.filter(y => !y.read).length); hlpDraw(); const b = document.querySelector(`[data-hlpread="${i}"]`); if (b) b.focus({preventScroll: true}); }
    catch { rd.disabled = false; toast('That didn’t save. Try again.'); }
  }
});
