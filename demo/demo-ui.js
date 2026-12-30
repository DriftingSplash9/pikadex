// The "Demo" button on every page of the demo: says the data is made up, switches between the three people, and starts afresh.
(() => {
  const host = document.createElement('div'), root = host.attachShadow({ mode: 'open' }); host.id = 'demo-badge';
  root.innerHTML = `<style>
  :host{all:initial;position:fixed;z-index:2147483000;left:0;top:42%;font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
  button{font:inherit;cursor:pointer;min-height:44px}
  .tab{writing-mode:vertical-rl;transform:rotate(180deg);min-height:0;padding:12px 5px;border:1px solid #0003;border-left:0;border-radius:8px 0 0 8px;background:#1f2a44;color:#fff;font-weight:600;font-size:12px;letter-spacing:.04em}
  button:focus-visible{outline:3px solid #ffbf3f;outline-offset:2px}
  .box{position:fixed;left:12px;top:50%;transform:translateY(-50%);width:min(320px,calc(100vw - 24px));box-sizing:border-box;padding:16px;border-radius:12px;background:#fff;color:#1c2030;box-shadow:0 10px 40px #0006}
  .box[hidden]{display:none} h2{font-size:16px;margin:0 0 6px} p{margin:0 0 10px} .row{display:flex;gap:8px;flex-wrap:wrap}
  .row button{flex:1;padding:8px 10px;border:1px solid #c6ccda;border-radius:8px;background:#f4f6fb;color:inherit;font-weight:600} .row+p{margin-top:12px}
  @media (prefers-color-scheme:dark){.box{background:#171d2c;color:#e8ebf4}.row button{background:#232b3e;border-color:#3a4460}}</style>
  <button class="tab" aria-expanded="false" aria-controls="box">Demo</button>
  <div class="box" id="box" role="dialog" aria-label="About this demo" hidden><h2>Demo with sample data</h2>
  <p>The collection, the people and the price history are made up, and the card pictures are drawn stand-ins. It all runs in your browser, and nothing is sent anywhere.</p>
  <p>Use it as:</p><div class="row"><button data-as="owner">Owner</button><button data-as="robin">Robin</button><button data-as="alex">Alex</button></div>
  <p>On the sign-in page, the passphrase for all three is <b>demo</b>.</p>
  <div class="row"><button data-reset>Start afresh</button><button data-close>Close</button></div></div>`;
  const tab = root.querySelector('.tab'), box = root.querySelector('.box');
  const show = on => { box.hidden = !on; tab.setAttribute('aria-expanded', on); (on ? root.querySelector('[data-as]') : tab).focus(); };
  const post = async (u, b) => { b.disabled = true; const r = await fetch(u, { method: 'POST' }); if (r.ok) location.href = '/'; else b.disabled = false; };
  root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b === tab) show(box.hidden); else if (b.dataset.as) post('/__demo/as?u=' + b.dataset.as, b); else if ('reset' in b.dataset) post('/__demo/reset', b); else show(false); });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { e.stopPropagation(); show(false); } });
  document.body.appendChild(host);
})();
