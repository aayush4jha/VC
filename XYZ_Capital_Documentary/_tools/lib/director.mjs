// The camera operator and stagehand: captures the page with Chrome's
// screencast and performs every on-screen action with a visible, eased
// cursor, so the film shows real interactions with the running app.
import fs from 'node:fs';
import path from 'node:path';

export const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export class Director {
    constructor(page, { outDir }) {
        this.page = page;
        this.outDir = outDir;
        this.frames = [];
        this.marks = [];
        this.pending = new Set();
        this.warnings = [];
        this.cursor = { x: 960, y: 540 };
    }

    // ─── Capture ─────────────────────────────────────────────────────
    async startCapture() {
        fs.mkdirSync(path.join(this.outDir, 'frames'), { recursive: true });
        this.cdp = await this.page.context().newCDPSession(this.page);
        let n = 0;
        this.cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
            const file = `f${String(n++).padStart(6, '0')}.jpg`;
            this.frames.push({ file, t: metadata.timestamp });
            const p = fs.promises.writeFile(path.join(this.outDir, 'frames', file), Buffer.from(data, 'base64'));
            this.pending.add(p); p.finally(() => this.pending.delete(p));
            this.cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
        });
        await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
        this.t0 = Date.now() / 1000;
        this.mark('start');
    }

    /** Stop sending frames; the last frame simply holds until capture resumes. */
    async pauseCapture() { if (this.cdp) await this.cdp.send('Page.stopScreencast').catch(() => {}); }
    async resumeCapture() {
        if (this.cdp) await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
    }

    /** A full navigation, hidden behind the current title card. */
    async gotoBehindCard(url, cardOpts) {
        await this.pauseCapture();
        await this.page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
        await sleep(600);
        await this.doc('card', cardOpts);
        await this.doc('cursor', this.cursor.x, this.cursor.y, 0);
        await sleep(900);
        await this.resumeCapture();
    }

    async stopCapture() {
        this.mark('end');
        await sleep(300);
        await this.cdp.send('Page.stopScreencast').catch(() => {});
        await Promise.all([...this.pending]);
        const timeline = { frames: this.frames, marks: this.marks, warnings: this.warnings };
        fs.writeFileSync(path.join(this.outDir, 'timeline.json'), JSON.stringify(timeline, null, 1));
        return timeline;
    }

    mark(type, data = {}) {
        const m = { type, t: Date.now() / 1000, ...data };
        this.marks.push(m);
        return m;
    }

    warn(msg) {
        const line = `${this.beat || '-'}: ${msg}`;
        this.warnings.push(line);
        console.log(`    ! ${line}`);
    }

    /** First line of a Playwright error, plus whatever was intercepting the pointer. */
    static why(e) {
        const lines = String(e.message).split('\n');
        const blocker = lines.find(l => /intercepts pointer events/.test(l));
        return lines[0] + (blocker ? ` — ${blocker.trim().slice(0, 160)}` : '');
    }

    // ─── Overlay graphics ────────────────────────────────────────────
    doc(fn, ...args) {
        return this.page.evaluate(([fn, args]) => window.__doc?.[fn]?.(...args), [fn, args]).catch(() => {});
    }
    caption(k, b) { return this.doc('caption', k, b); }
    hideCaption() { return this.doc('hideCaption'); }
    note(html) { return this.doc('note', html); }
    hideNote() { return this.doc('hideNote'); }
    async card(opts) { await this.doc('card', opts); await sleep(750); }
    async hideCard() { await this.doc('hideCard'); await sleep(750); }
    unspot() { return this.doc('unspot'); }

    // ─── Cursor ──────────────────────────────────────────────────────
    async cursorTo(x, y, ms = 750) {
        const dist = Math.hypot(x - this.cursor.x, y - this.cursor.y);
        const t = Math.max(350, Math.min(ms, 250 + dist * 0.55));
        await this.doc('cursor', x, y, t);
        this.cursor = { x, y };
        await this.page.mouse.move(x, y, { steps: 6 }).catch(() => {});
        await sleep(t + 40);
    }

    async box(locator) {
        const el = locator.first();
        await el.waitFor({ state: 'visible', timeout: 10000 });
        await el.scrollIntoViewIfNeeded({ timeout: 4000 }).catch(() => {});
        const b = await el.boundingBox();
        if (!b) throw new Error('no bounding box');
        return b;
    }

    async hover(locator, { ms } = {}) {
        try {
            const b = await this.box(locator);
            await this.cursorTo(b.x + b.width / 2, b.y + b.height / 2, ms);
        } catch (e) { this.warn(`hover: ${Director.why(e)}`); }
    }

    async click(locator, { after = 450, ms, force = false } = {}) {
        try {
            const b = await this.box(locator);
            const x = b.x + b.width / 2, y = b.y + b.height / 2;
            await this.cursorTo(x, y, ms);
            await this.doc('ripple', x, y);
            await sleep(120);
            await locator.first().click({ timeout: 8000, force });
            await sleep(after);
            return true;
        } catch (e) {
            this.warn(`click: ${Director.why(e)}`);
            return false;
        }
    }

    async type(locator, text, { delay = 85 } = {}) {
        if (!(await this.click(locator, { after: 200 }))) return;
        await this.page.keyboard.type(text, { delay });
    }

    async press(key, after = 400) { await this.page.keyboard.press(key); await sleep(after); }

    /** Click an empty area to dismiss a popover whose backdrop catches outside clicks. */
    async clickOutside(x = 760, y = 300, after = 500) {
        await this.cursorTo(x, y, 600);
        await this.doc('ripple', x, y);
        await this.page.mouse.click(x, y).catch(() => {});
        await sleep(after);
    }

    /** Sidebar navigation, the way a person would do it. */
    async nav(label, after = 1300) {
        const link = this.page.locator('aside a').filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) });
        const ok = await this.click(link, { after });
        if (!ok) this.warn(`nav to ${label} failed`);
        await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    }

    // ─── Spotlight & zoom ────────────────────────────────────────────
    /** Rectangle of the card around a piece of text: walk up until the box is big enough. */
    async rectAround(text, { minW = 300, minH = 80, exact = true, nth = 0 } = {}) {
        return this.page.evaluate(({ text, minW, minH, exact, nth }) => {
            const all = [...document.querySelectorAll('body *')].filter(e => {
                if (e.closest('#doc-root')) return false;
                const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
                return exact ? own === text : own.includes(text);
            });
            let el = all[nth];
            if (!el) return null;
            while (el.parentElement && el !== document.body) {
                const r = el.getBoundingClientRect();
                if (r.width >= minW && r.height >= minH) return { x: r.x, y: r.y, width: r.width, height: r.height };
                el = el.parentElement;
            }
            return null;
        }, { text, minW, minH, exact, nth });
    }

    async spotRect(r, { dim = false, pad = 8 } = {}) {
        if (!r) return this.warn('spot: nothing to highlight');
        await this.doc('spot', r, dim, pad);
    }

    async spot(locator, opts = {}) {
        try { await this.spotRect(await this.box(locator), opts); } catch (e) { this.warn(`spot: ${e.message.split('\n')[0]}`); }
    }

    async spotText(text, opts = {}) { await this.spotRect(await this.rectAround(text, opts), opts); }

    /** Union of several elements (a row of KPI cards, an action bar). */
    async spotAll(locator, opts = {}) {
        const boxes = (await locator.evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; })))
            .filter(b => b.r > b.x);
        if (!boxes.length) return this.warn('spotAll: nothing matched');
        const u = boxes.reduce((a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) }));
        await this.spotRect({ x: u.x, y: u.y, width: u.r - u.x, height: u.b - u.y }, opts);
    }

    async zoomOn(r, scale = 1.25) {
        if (!r) return;
        await this.doc('zoom', r.x + r.width / 2, r.y + r.height / 2, scale);
        await sleep(1150);
    }
    async unzoom() { await this.doc('unzoom'); await sleep(1050); }

    // ─── Scrolling ───────────────────────────────────────────────────
    /** Eased scroll of the main content (or the scroll container around some text). */
    async scrollTo(target, { within = '.page-content', ms = 1500, offset = 96 } = {}) {
        const ok = await this.page.evaluate(async ({ target, within, ms, offset }) => {
            // Exact text first; then a heading whose text is split across elements ("Overdue / At Risk" + " (All)").
            const els = [...document.querySelectorAll('body *')].filter(e => !e.closest('#doc-root'));
            const own = (e) => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
            const find = (t) => els.find(e => own(e) === t)
                || els.find(e => e.children.length <= 4 && e.textContent.trim() === t)
                || els.find(e => own(e) && t.startsWith(own(e)) && own(e).length >= Math.min(12, t.length));
            let box;
            const el = typeof target === 'string' ? find(target) : null;
            if (within === 'auto' && el) {
                box = el.parentElement;
                while (box && !(box.scrollHeight > box.clientHeight + 20 && ['auto', 'scroll'].includes(getComputedStyle(box).overflowY))) box = box.parentElement;
            } else box = document.querySelector(within);
            if (!box) return false;
            const from = box.scrollTop;
            let to = typeof target === 'number' ? target
                : el ? from + el.getBoundingClientRect().top - box.getBoundingClientRect().top - offset : null;
            if (to === null) return false;
            to = Math.max(0, Math.min(to, box.scrollHeight - box.clientHeight));
            const start = performance.now();
            await new Promise(res => {
                const tick = (now) => {
                    const p = Math.min(1, (now - start) / ms);
                    const e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
                    box.scrollTop = from + (to - from) * e;
                    p < 1 ? requestAnimationFrame(tick) : res();
                };
                requestAnimationFrame(tick);
            });
            return true;
        }, { target, within, ms, offset });
        if (!ok) this.warn(`scroll to ${JSON.stringify(target)} failed`);
        await sleep(150);
    }
}
