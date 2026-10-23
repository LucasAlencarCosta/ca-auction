/**
 * Browser-side "film props" injected into every page of the promo recording (context.addInitScript):
 *  - an SVG arrow cursor that glides along a curved path with easing (requestAnimationFrame) and ripples on click;
 *  - eased smooth scrolling (window or any scroll container);
 *  - lower-third captions (brand gold, fade in/out) and a pulsing gold ring to point at an element;
 *  - a code "terminal" card (typed SQL) for the tamper scene.
 * Everything lives in `window.__promo`; the cursor position survives navigations through sessionStorage.
 */
export const OVERLAY_SCRIPT = `(() => {
  if (window.__promo) return;
  const P = (window.__promo = {});
  const GOLD = '#c9a24a';
  const css = \`
  #__promo-root{position:fixed;inset:0;z-index:2147483647;pointer-events:none;overflow:hidden;font-family:Inter,system-ui,sans-serif}
  #__promo-cursor{position:absolute;left:0;top:0;width:30px;height:30px;margin:-2px 0 0 -3px;will-change:transform;filter:drop-shadow(0 3px 5px rgba(0,0,0,.45));transition:opacity .4s}
  #__promo-cursor svg{display:block;width:30px;height:30px;transform-origin:3px 2px;transition:transform .12s ease}
  #__promo-cursor.press svg{transform:scale(.84)}
  .__promo-ripple{position:absolute;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:3px solid \${GOLD};background:rgba(201,162,74,.28);animation:__promo-rip .7s ease-out forwards}
  @keyframes __promo-rip{from{transform:scale(.4);opacity:.95}to{transform:scale(3.4);opacity:0}}
  .__promo-cap{zoom:.6667;position:absolute;max-width:960px;padding:22px 36px 24px 32px;background:rgba(18,15,9,.9);border-left:7px solid \${GOLD};border-radius:3px;color:#f7f4ec;box-shadow:0 22px 60px rgba(0,0,0,.45);opacity:0;transform:translateY(22px);transition:opacity .55s ease,transform .6s cubic-bezier(.2,.8,.2,1);backdrop-filter:blur(8px)}
  .__promo-cap.in{opacity:1;transform:none}
  .__promo-cap .k{font:700 19px/1 Inter,sans-serif;letter-spacing:.26em;text-transform:uppercase;color:\${GOLD};margin-bottom:12px}
  .__promo-cap .t{font:600 46px/1.12 'Playfair Display',Georgia,serif;color:#fff}
  .__promo-cap .s{font:400 25px/1.4 Inter,sans-serif;color:#e6dec7;margin-top:10px;max-width:1000px}
  .__promo-cap.bl{left:64px;bottom:60px}.__promo-cap.br{right:64px;bottom:60px}.__promo-cap.tl{left:64px;top:96px}.__promo-cap.tr{right:64px;top:96px}
  .__promo-cap.bc{left:0;right:0;margin:0 auto;width:fit-content;bottom:60px}
  .__promo-curtain{position:absolute;inset:0;background:#14110a;opacity:0;transition:opacity .45s ease}
  .__promo-ring{position:absolute;border:4px solid \${GOLD};border-radius:10px;box-shadow:0 0 0 6px rgba(201,162,74,.25),0 0 40px rgba(201,162,74,.55);opacity:0;transition:opacity .4s;animation:__promo-pulse 1.4s ease-in-out infinite}
  .__promo-ring.in{opacity:1}
  @keyframes __promo-pulse{50%{box-shadow:0 0 0 14px rgba(201,162,74,.12),0 0 56px rgba(201,162,74,.8)}}
  .__promo-term{zoom:.6667;position:absolute;width:1040px;background:#0d0b07;border:1px solid #4a3f1e;border-radius:10px;box-shadow:0 30px 80px rgba(0,0,0,.6);opacity:0;transform:translateY(24px) scale(.98);transition:opacity .5s,transform .6s cubic-bezier(.2,.8,.2,1);overflow:hidden}
  .__promo-term.in{opacity:1;transform:none}
  .__promo-term .bar{display:flex;gap:9px;align-items:center;padding:12px 16px;background:#1a1710;color:#9c9275;font:500 15px Inter,sans-serif}
  .__promo-term .bar i{width:13px;height:13px;border-radius:50%;background:#5a4d26;display:block}
  .__promo-term .bar b{margin-left:10px;font-weight:600}
  .__promo-term pre{margin:0;padding:22px 26px 26px;color:#e6dec7;font:500 24px/1.55 ui-monospace,'SF Mono',Menlo,monospace;white-space:pre-wrap;min-height:150px}
  .__promo-term .kw{color:#c9a24a}.__promo-term .num{color:#7fd0a0}.__promo-term .cm{color:#8b8368}.__promo-term .bad{color:#ff8a80}
  .__promo-term .caret{display:inline-block;width:12px;height:26px;background:#c9a24a;vertical-align:-4px;animation:__promo-blink 1s steps(1) infinite}
  @keyframes __promo-blink{50%{opacity:0}}
  \`;
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let root, cursor, pos = { x: 0, y: 0 };
  try { const s = (sessionStorage.getItem('__promo_pos') || '').split(','); if (s.length === 2) pos = { x: +s[0], y: +s[1] }; else pos = { x: window.innerWidth * 0.62, y: window.innerHeight * 0.78 }; } catch { pos = { x: 960, y: 800 }; }

  function build() {
    if (root || !document.documentElement) return;
    const style = document.createElement('style'); style.textContent = css; document.documentElement.appendChild(style);
    root = document.createElement('div'); root.id = '__promo-root';
    cursor = document.createElement('div'); cursor.id = '__promo-cursor';
    cursor.innerHTML = '<svg width="44" height="44" viewBox="0 0 44 44"><path d="M4 3 L4 31 L11.5 24.6 L16.6 36.6 L22.2 34.2 L17.1 22.4 L27 22.2 Z" fill="#fff" stroke="#1e1a12" stroke-width="2.4" stroke-linejoin="round"/></svg>';
    root.appendChild(cursor);
    document.documentElement.appendChild(root);
    try { if (sessionStorage.getItem('__promo_curtain') === '1') { const c = document.createElement('div'); c.className = '__promo-curtain'; c.id = '__promo-curtain'; c.style.transition = 'none'; c.style.opacity = '1'; root.appendChild(c); } } catch {}
    place(pos.x, pos.y);
    P.setCursorVisible(window.__promoCursorVisible !== false);
  }
  function place(x, y) { pos = { x, y }; if (cursor) cursor.style.transform = 'translate(' + x + 'px,' + y + 'px)'; }
  function save() { try { sessionStorage.setItem('__promo_pos', pos.x + ',' + pos.y); } catch {} }
  addEventListener('beforeunload', save);
  addEventListener('pagehide', save);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
  new MutationObserver(() => { if (root && !root.isConnected) document.documentElement.appendChild(root); else if (!root) build(); }).observe(document, { childList: true, subtree: false });

  P.setCursorVisible = (v) => { window.__promoCursorVisible = v; if (cursor) cursor.style.opacity = v ? '1' : '0'; };
  P.cursorPos = () => pos;

  /** Glide to (x, y) along a gentle arc. */
  P.moveTo = (x, y, ms = 900) => new Promise((resolve) => {
    build();
    const x0 = pos.x, y0 = pos.y, dx = x - x0, dy = y - y0, dist = Math.hypot(dx, dy) || 1;
    const bend = Math.min(90, dist * 0.14) * (dx >= 0 ? -1 : 1);
    const cx = x0 + dx / 2 + (-dy / dist) * bend, cy = y0 + dy / 2 + (dx / dist) * bend;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / ms), e = easeInOut(t), u = 1 - e;
      place(u * u * x0 + 2 * u * e * cx + e * e * x, u * u * y0 + 2 * u * e * cy + e * e * y);
      if (t < 1) requestAnimationFrame(step); else { save(); resolve(); }
    };
    requestAnimationFrame(step);
  });
  P.click = () => {
    build(); if (!root) return;
    const r = document.createElement('div'); r.className = '__promo-ripple'; r.style.left = pos.x + 'px'; r.style.top = pos.y + 'px';
    root.appendChild(r); setTimeout(() => r.remove(), 800);
    cursor.classList.add('press'); setTimeout(() => cursor.classList.remove('press'), 160);
  };

  /** Eased smooth scroll. \`el\` = scroll container or null for the window. */
  P.scrollTo = (top, ms = 1400, el = null) => new Promise((resolve) => {
    const root = document.documentElement, prev = root.style.scrollBehavior; root.style.scrollBehavior = 'auto';
    const get = () => (el ? el.scrollTop : window.scrollY), set = (v) => (el ? (el.scrollTop = v) : window.scrollTo(0, v));
    const from = get(), max = (el ? el.scrollHeight - el.clientHeight : root.scrollHeight - window.innerHeight);
    const to = Math.max(0, Math.min(max, top)); const start = performance.now();
    if (Math.abs(to - from) < 2) { root.style.scrollBehavior = prev; return resolve(); }
    const step = (now) => { const t = Math.min(1, (now - start) / ms); set(from + (to - from) * easeInOut(t)); if (t < 1) requestAnimationFrame(step); else { root.style.scrollBehavior = prev; resolve(); } };
    requestAnimationFrame(step);
  });
  P.scrollBy = (dy, ms = 1400) => P.scrollTo(window.scrollY + dy, ms);
  /** Scroll so the element sits at \`frac\` of the viewport height (0.5 = centred). */
  P.scrollToEl = (selector, ms = 1300, frac = 0.45) => {
    const el = document.querySelector(selector); if (!el) return Promise.resolve();
    const r = el.getBoundingClientRect(); return P.scrollTo(window.scrollY + r.top - window.innerHeight * frac + r.height / 2, ms);
  };

  /** Lower-third caption. opts: {kicker,title,sub,pos:'bl'|'br'|'tl'|'tr'|'bc'} */
  let capEl = null;
  P.caption = async (o) => {
    build(); await P.captionHide();
    const c = document.createElement('div'); c.className = '__promo-cap ' + (o.pos || 'bl');
    c.innerHTML = (o.kicker ? '<div class="k"></div>' : '') + '<div class="t"></div>' + (o.sub ? '<div class="s"></div>' : '');
    if (o.kicker) c.querySelector('.k').textContent = o.kicker;
    c.querySelector('.t').textContent = o.title; if (o.sub) c.querySelector('.s').textContent = o.sub;
    root.appendChild(c); capEl = c; void c.offsetWidth; c.classList.add('in'); await sleep(620);
  };
  P.captionHide = async () => { const c = capEl; capEl = null; if (!c) return; c.classList.remove('in'); await sleep(520); c.remove(); };

  /** Pulsing ring around an element (follows scrolling); returns nothing, hide with ringHide(). */
  let rings = [];
  P.ring = (selector, pad = 10) => {
    build(); const el = typeof selector === 'string' ? document.querySelector(selector) : selector; if (!el) return;
    const ring = document.createElement('div'); ring.className = '__promo-ring'; root.appendChild(ring);
    const upd = () => { if (!ring.isConnected) return; const r = el.getBoundingClientRect(); Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' }); requestAnimationFrame(upd); };
    upd(); void ring.offsetWidth; ring.classList.add('in'); rings.push(ring);
  };
  P.ringHide = async () => { const rs = rings; rings = []; rs.forEach((r) => r.classList.remove('in')); await sleep(450); rs.forEach((r) => r.remove()); };

  /** Fade the page to the brand dark colour (and keep it dark across a reload) or back. Hides skeleton loading states. */
  P.curtain = async (on) => {
    build(); let c = document.getElementById('__promo-curtain');
    try { sessionStorage.setItem('__promo_curtain', on ? '1' : '0'); } catch {}
    if (!c && !on) return;
    if (!c) { c = document.createElement('div'); c.className = '__promo-curtain'; c.id = '__promo-curtain'; root.appendChild(c); void c.offsetWidth; }
    c.style.transition = 'opacity .45s ease'; c.style.opacity = on ? '1' : '0'; await sleep(500);
    if (!on) c.remove();
  };

  /** Terminal card with typed lines. lines: [{html, type:true|false}] */
  let termEl = null;
  P.terminal = async (title, lines, pos, speed = 22) => {
    build(); await P.terminalHide();
    pos = pos || { left: Math.round((window.innerWidth / 0.6667 - 1040) / 2), top: 150 };
    const t = document.createElement('div'); t.className = '__promo-term'; t.style.left = pos.left + 'px'; t.style.top = pos.top + 'px';
    t.innerHTML = '<div class="bar"><i></i><i></i><i></i><b></b></div><pre></pre>'; t.querySelector('b').textContent = title;
    root.appendChild(t); termEl = t; void t.offsetWidth; t.classList.add('in'); await sleep(700);
    const pre = t.querySelector('pre');
    for (const line of lines) {
      const holder = document.createElement('div'); pre.appendChild(holder);
      if (line.instant) { holder.innerHTML = line.html; await sleep(line.wait ?? 500); continue; }
      const tmp = document.createElement('div'); tmp.innerHTML = line.html; const text = tmp.textContent;
      // type the plain text, then swap in the highlighted markup
      for (let i = 1; i <= text.length; i++) { holder.textContent = text.slice(0, i); await sleep(speed); }
      holder.innerHTML = line.html; await sleep(line.wait ?? 350);
    }
  };
  P.terminalHide = async () => { const t = termEl; termEl = null; if (!t) return; t.classList.remove('in'); await sleep(550); t.remove(); };
})();`;
