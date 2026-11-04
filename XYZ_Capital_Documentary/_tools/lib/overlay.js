// The documentary's on-screen graphics, injected into the page at record
// time. It sits outside <body> (so app zooms do not scale it), never takes
// pointer events, and changes nothing in the application.
(() => {
    if (window.__doc) return;
    const BRAND_A = '#b91c1c', BRAND_B = '#f97316';
    const css = `
    #doc-root { position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    #doc-root * { box-sizing: border-box; }
    .doc-cursor { position: fixed; left: 0; top: 0; width: 26px; height: 26px; transform: translate(960px, 540px); transition: transform var(--t, 700ms) cubic-bezier(.45,.05,.25,1); will-change: transform; }
    .doc-cursor svg { filter: drop-shadow(0 2px 3px rgba(0,0,0,.35)); }
    .doc-halo { position: fixed; left: -18px; top: -18px; width: 36px; height: 36px; border-radius: 50%; background: rgba(249,115,22,.18); border: 2px solid rgba(249,115,22,.45); transform: translate(960px,540px) scale(.0); transition: transform var(--t,700ms) cubic-bezier(.45,.05,.25,1), opacity .3s; opacity: 0; }
    .doc-ripple { position: fixed; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 50%; border: 3px solid ${BRAND_B}; animation: doc-ripple .65s ease-out forwards; }
    @keyframes doc-ripple { from { transform: scale(.4); opacity: .95; } to { transform: scale(4.2); opacity: 0; } }
    .doc-spot { position: fixed; border-radius: 12px; border: 3px solid ${BRAND_B}; box-shadow: 0 0 0 6px rgba(249,115,22,.18), 0 0 0 9999px rgba(15,15,35,0); transition: all .55s cubic-bezier(.4,0,.2,1); opacity: 0; }
    .doc-spot.on { opacity: 1; }
    .doc-spot.dim { box-shadow: 0 0 0 6px rgba(249,115,22,.18), 0 0 0 9999px rgba(15,15,35,.42); }
    .doc-caption { position: fixed; right: 44px; bottom: 64px; width: 560px; padding: 22px 26px 22px 30px; border-radius: 16px; background: rgba(15,15,35,.88); backdrop-filter: blur(14px); color: #fff; box-shadow: 0 24px 60px rgba(0,0,0,.35); opacity: 0; transform: translateY(18px); transition: opacity .55s ease, transform .55s cubic-bezier(.2,.8,.2,1); overflow: hidden; }
    .doc-caption.on { opacity: 1; transform: none; }
    .doc-caption::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 6px; background: linear-gradient(${BRAND_B}, ${BRAND_A}); }
    .doc-caption .k { font-size: 13px; font-weight: 700; letter-spacing: 2.4px; color: #fdba74; text-transform: uppercase; margin-bottom: 8px; }
    .doc-caption .b { font-size: 21px; line-height: 1.45; font-weight: 450; color: rgba(255,255,255,.94); }
    .doc-card { position: fixed; inset: 0; display: flex; flex-direction: column; justify-content: center; padding: 0 160px; color: #fff; opacity: 0; transition: opacity .7s ease;
        background: radial-gradient(1200px 700px at 85% 20%, rgba(249,115,22,.22), transparent 60%), radial-gradient(900px 600px at 10% 90%, rgba(185,28,28,.28), transparent 60%), linear-gradient(135deg, #0f0f23 0%, #1a1a3e 55%, #0f0f23 100%); }
    .doc-card.on { opacity: 1; }
    .doc-card .inner { transform: translateY(24px); transition: transform 1.1s cubic-bezier(.2,.8,.2,1); }
    .doc-card.on .inner { transform: none; }
    .doc-card .logo { width: 84px; height: 84px; border-radius: 20px; margin-bottom: 34px; box-shadow: 0 10px 40px rgba(249,115,22,.35); }
    .doc-card .num { font-size: 18px; font-weight: 700; letter-spacing: 4px; text-transform: uppercase; color: #fdba74; margin-bottom: 18px; }
    .doc-card .title { font-size: 76px; font-weight: 800; letter-spacing: -1.5px; line-height: 1.05; max-width: 1400px; }
    .doc-card .sub { font-size: 28px; font-weight: 400; color: rgba(255,255,255,.72); margin-top: 22px; max-width: 1200px; line-height: 1.4; }
    .doc-card .rule { width: 120px; height: 5px; border-radius: 3px; background: linear-gradient(90deg, ${BRAND_B}, ${BRAND_A}); margin-top: 38px; }
    .doc-card.center { align-items: center; text-align: center; padding: 0; }
    .doc-card.center .rule { margin-left: auto; margin-right: auto; }
    .doc-card.center .logo { margin-left: auto; margin-right: auto; }
    .doc-badge { position: fixed; right: 18px; bottom: 16px; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; letter-spacing: .3px; color: #475569; background: rgba(255,255,255,.92); border: 1px solid #e2e8f0; box-shadow: 0 2px 8px rgba(15,23,42,.08); }
    .doc-note { position: fixed; left: 50%; top: 92px; transform: translate(-50%, -8px); padding: 12px 20px; border-radius: 12px; background: rgba(15,15,35,.9); color: #fff; font-size: 17px; font-weight: 500; opacity: 0; transition: opacity .45s, transform .45s; box-shadow: 0 12px 30px rgba(0,0,0,.3); max-width: 1100px; text-align: center; }
    .doc-note.on { opacity: 1; transform: translate(-50%, 0); }
    .doc-note b { color: #fdba74; font-weight: 700; }
    `;

    function mount() {
        if (document.getElementById('doc-root')) return;
        const style = document.createElement('style');
        style.id = 'doc-style';
        style.textContent = css;
        document.documentElement.appendChild(style);
        const root = document.createElement('div');
        root.id = 'doc-root';
        root.innerHTML = `
          <div class="doc-spot"></div>
          <div class="doc-halo"></div>
          <div class="doc-cursor"><svg width="26" height="26" viewBox="0 0 26 26"><path d="M4 2 L4 21 L9.2 16.4 L12.6 24 L16 22.5 L12.7 15 L19.8 15 Z" fill="#111827" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></div>
          <div class="doc-caption"><div class="k"></div><div class="b"></div></div>
          <div class="doc-note"></div>
          <div class="doc-card"><div class="inner"></div></div>
          <div class="doc-badge">Demo environment · fictional data</div>`;
        document.documentElement.appendChild(root);
        const s = window.__docState;
        if (s) { setCursor(s.x, s.y, 0); }
    }

    const $ = (sel) => document.querySelector(`#doc-root ${sel}`);
    function setCursor(x, y, ms) {
        const c = $('.doc-cursor'), h = $('.doc-halo');
        if (!c) return;
        c.style.setProperty('--t', `${ms}ms`); h.style.setProperty('--t', `${ms}ms`);
        c.style.transform = `translate(${x}px, ${y}px)`;
        h.style.transform = `translate(${x}px, ${y}px) scale(${h.dataset.on ? 1 : 0})`;
        window.__docState = { x, y };
    }

    window.__doc = {
        mount,
        cursor: (x, y, ms = 700) => setCursor(x, y, ms),
        halo: (on) => { const h = $('.doc-halo'); h.dataset.on = on ? '1' : ''; h.style.opacity = on ? 1 : 0; const s = window.__docState || { x: 960, y: 540 }; setCursor(s.x, s.y, 200); },
        ripple: (x, y) => { const r = document.createElement('div'); r.className = 'doc-ripple'; r.style.left = `${x}px`; r.style.top = `${y}px`; document.getElementById('doc-root').appendChild(r); setTimeout(() => r.remove(), 800); },
        caption: (k, b) => { const c = $('.doc-caption'); c.querySelector('.k').textContent = k; c.querySelector('.b').textContent = b; c.classList.add('on'); },
        hideCaption: () => $('.doc-caption')?.classList.remove('on'),
        note: (html) => { const n = $('.doc-note'); n.innerHTML = html; n.classList.add('on'); },
        hideNote: () => $('.doc-note')?.classList.remove('on'),
        spot: (r, dim = false, pad = 8) => {
            const s = $('.doc-spot');
            Object.assign(s.style, { left: `${r.x - pad}px`, top: `${r.y - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
            s.classList.add('on'); s.classList.toggle('dim', dim);
        },
        unspot: () => { const s = $('.doc-spot'); s?.classList.remove('on', 'dim'); },
        card: ({ num = '', title = '', sub = '', logo = true, center = false }) => {
            const c = $('.doc-card');
            c.classList.toggle('center', center);
            c.querySelector('.inner').innerHTML = `${logo ? '<img class="logo" src="/assets/logo.svg" alt="">' : ''}${num ? `<div class="num">${num}</div>` : ''}<div class="title">${title}</div>${sub ? `<div class="sub">${sub}</div>` : ''}<div class="rule"></div>`;
            void c.offsetWidth; c.classList.add('on');
        },
        hideCard: () => $('.doc-card')?.classList.remove('on'),
        zoom: (x, y, s) => { const b = document.body; b.style.transition = 'transform 1.1s cubic-bezier(.4,0,.2,1)'; b.style.transformOrigin = `${x}px ${y}px`; b.style.transform = `scale(${s})`; },
        unzoom: () => { const b = document.body; b.style.transition = 'transform 1s cubic-bezier(.4,0,.2,1)'; b.style.transform = 'none'; },
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
    // Re-mount if a navigation replaced the document element's children.
    new MutationObserver(() => { if (!document.getElementById('doc-root') && document.body) mount(); }).observe(document.documentElement, { childList: true });
})();
