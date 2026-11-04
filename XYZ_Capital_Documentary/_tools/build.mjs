// Phase 5: the edit. Frames → 30 fps H.264; narration placed at the exact
// moment each beat began; a music bed that ducks under the voice; soft
// subtitles; a thumbnail; and the script, storyboard and checklist documents.
//   STORY=short node build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { CHROME } from './lib/session.mjs';

const require = createRequire(import.meta.url);
const FFMPEG = require('ffmpeg-static');
const FFPROBE = require('ffprobe-static').path;
const SHORT = process.env.STORY === 'short';
const { CHAPTERS, ALL_BEATS } = await import(SHORT ? './storyboard-short.mjs' : './storyboard.mjs');
const DOC = new URL('../', import.meta.url).pathname;
const BUILD = path.join(DOC, '_build');
const TAKE = path.join(BUILD, SHORT ? 'take-short' : 'take');
const AUDIO = path.join(BUILD, SHORT ? 'audio-short' : 'audio');
const WORK = path.join(BUILD, SHORT ? 'edit-short' : 'edit');
fs.mkdirSync(WORK, { recursive: true });
const ff = (...args) => execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });

const timeline = JSON.parse(fs.readFileSync(path.join(TAKE, 'timeline.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(AUDIO, 'manifest.json'), 'utf8'));
const frames = timeline.frames;
const T0 = frames[0].t;
const END = timeline.marks.find(m => m.type === 'end').t;
const DURATION = END - T0;
const beats = timeline.marks.filter(m => m.type === 'beat');
console.log(`take: ${frames.length} frames, ${DURATION.toFixed(2)}s`);

// ─── 1. Picture ───────────────────────────────────────────────────────
const list = [];
frames.forEach((f, i) => {
    const next = i + 1 < frames.length ? frames[i + 1].t : END;
    list.push(`file '${path.join(TAKE, 'frames', f.file)}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`);
});
list.push(`file '${path.join(TAKE, 'frames', frames.at(-1).file)}'`);
fs.writeFileSync(path.join(WORK, 'frames.txt'), list.join('\n'));
const video = path.join(WORK, 'video.mp4');
ff('-f', 'concat', '-safe', '0', '-i', path.join(WORK, 'frames.txt'), '-vf', 'fps=30,scale=1920:1080:flags=lanczos,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-g', '60', '-t', DURATION.toFixed(3), video);
console.log('✔ picture');

// ─── 2. Narration, each clip at its recorded moment ──────────────────
const RATE = 48000;
const out = new Int16Array(Math.ceil(DURATION * RATE) + RATE);
const subs = [];
for (const b of beats) {
    if (!b.audio) continue;
    const buf = fs.readFileSync(path.join(AUDIO, b.audio.file));
    const dataAt = buf.indexOf(Buffer.from('data')) + 8;
    const pcm = new Int16Array(buf.buffer.slice(buf.byteOffset + dataAt, buf.byteOffset + buf.length - ((buf.length - dataAt) % 2)));
    const start = b.audio.start - T0;
    const at = Math.round(start * RATE);
    for (let i = 0; i < pcm.length && at + i < out.length; i++) out[at + i] = Math.max(-32768, Math.min(32767, out[at + i] + pcm[i]));
    subs.push({ start, end: start + b.audio.duration, text: manifest.clips[b.id].text, id: b.id });
}
const wav = (pcm, rate) => {
    const h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.byteLength, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16);
    h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
    h.write('data', 36); h.writeUInt32LE(pcm.byteLength, 40);
    return Buffer.concat([h, Buffer.from(pcm.buffer)]);
};
const narration = path.join(WORK, 'narration.wav');
fs.writeFileSync(narration, wav(out, RATE));
console.log('✔ narration');

// ─── 3. Music bed ─────────────────────────────────────────────────────
const music = path.join(WORK, 'music.wav');
execFileSync('python3', ['-I', new URL('./music.py', import.meta.url).pathname, String(Math.ceil(DURATION) + 1), music], { stdio: 'inherit' });

// ─── 4. Subtitles ─────────────────────────────────────────────────────
const tc = (s) => { const ms = Math.max(0, Math.round(s * 1000)); const p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
const wrap = (t) => { if (t.length <= 60) return t; const mid = t.lastIndexOf(' ', Math.ceil(t.length / 2) + 6); return `${t.slice(0, mid)}\n${t.slice(mid + 1)}`; };
const srt = subs.map((s, i) => `${i + 1}\n${tc(s.start)} --> ${tc(s.end)}\n${wrap(s.text)}\n`).join('\n');
const srtFile = path.join(DOC, 'XYZ_Capital_Subtitles.srt');
fs.writeFileSync(srtFile, srt);

// ─── 5. Mix and master ────────────────────────────────────────────────
const FINAL = path.join(DOC, 'XYZ_Capital_Full_Walkthrough.mp4');
const fadeOut = (DURATION - 2.5).toFixed(2);
ff('-i', video, '-i', narration, '-i', music, '-i', srtFile,
    '-filter_complex',
    `[1:a]aresample=48000,asplit=2[n1][n2];` +
    `[2:a]aresample=48000,volume=0.30,afade=t=in:st=0:d=1.5,afade=t=out:st=${fadeOut}:d=2.5[m];` +
    `[m][n1]sidechaincompress=threshold=0.02:ratio=5:attack=30:release=500[md];` +
    `[md][n2]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.93[a]`,
    '-map', '0:v', '-map', '[a]', '-map', '3:s', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-c:s', 'mov_text',
    '-metadata', 'title=Venture Capital Platform — Product Walkthrough (XYZ Capital demo workspace)', '-metadata:s:s:0', 'language=eng', '-movflags', '+faststart',
    '-t', DURATION.toFixed(3), FINAL);
console.log(`✔ ${FINAL}`);

// ─── 6. Thumbnail ─────────────────────────────────────────────────────
const analyticsBeat = beats.find(b => /s5|ana-3/.test(b.id)) || beats[Math.floor(beats.length / 2)];
const still = path.join(WORK, 'still.png');
ff('-ss', (analyticsBeat.t - T0 + 3.2).toFixed(2), '-i', video, '-frames:v', '1', still);
const shot = `data:image/png;base64,${fs.readFileSync(still).toString('base64')}`;
const browser = await chromium.launch({ executablePath: CHROME });
const pg = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await pg.setContent(`<!doctype html><html><body style="margin:0;width:1920px;height:1080px;overflow:hidden;font-family:Inter,-apple-system,'Segoe UI',sans-serif;
  background:radial-gradient(1100px 700px at 85% 15%,rgba(249,115,22,.28),transparent 60%),radial-gradient(900px 600px at 5% 95%,rgba(185,28,28,.35),transparent 60%),linear-gradient(135deg,#0f0f23,#1a1a3e 55%,#0f0f23);">
  <img src="${shot}" style="position:absolute;right:-120px;top:150px;width:1240px;border-radius:22px;box-shadow:0 40px 120px rgba(0,0,0,.55);transform:perspective(1800px) rotateY(-14deg) rotateX(4deg);border:1px solid rgba(255,255,255,.12)">
  <div style="position:absolute;left:120px;top:250px;width:760px;color:#fff">
    <div style="font-size:22px;font-weight:700;letter-spacing:5px;color:#fdba74;margin:0 0 18px;text-transform:uppercase">Product Walkthrough</div>
    <div style="font-size:96px;font-weight:800;letter-spacing:-2px;line-height:1.02">Venture capital<br>platform</div>
    <div style="font-size:34px;color:rgba(255,255,255,.78);margin-top:26px;line-height:1.35">One platform for the entire<br>investment lifecycle</div>
    <div style="font-size:22px;color:rgba(255,255,255,.55);margin-top:22px">Shown with XYZ Capital's demo workspace</div>
    <div style="width:150px;height:6px;border-radius:3px;background:linear-gradient(90deg,#f97316,#b91c1c);margin-top:44px"></div>
  </div></body></html>`);
await pg.waitForTimeout(400);
await pg.screenshot({ path: path.join(DOC, 'XYZ_Capital_Thumbnail.png') });
await browser.close();
console.log('✔ thumbnail');

// ─── 7. Documents ─────────────────────────────────────────────────────
const probe = JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', FINAL]).toString());
const v = probe.streams.find(s => s.codec_type === 'video');
const total = Number(probe.format.duration);
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const SHOTS = {
    s1: ['Dashboard', 'Title card dissolves to the live dashboard; spotlight on the four pipeline KPIs (active pipeline, my companies, unassigned, at risk).'],
    s2: ['Deal Flow', 'Cursor navigates via the sidebar to the Kanban board; slow zoom onto a live deal card (flags, sector, round, days, raise).'],
    s3: ['Company profile', 'A deal card opens to its full profile; spotlight on "Move to: Initial Screening", then the one-click stage move is made.'],
    s4: ['Portfolio', 'Sidebar to Portfolio; switch to Table view; spotlight on the holdings table (industry, location, stage, invested, valuation, MOIC, status).'],
    s5: ['Analytics', 'Sidebar to Analytics; scroll to the Returns Dashboard; spotlight on Portfolio XIRR, Blended MOIC, DPI and TVPI.'],
    s6: ['Legal', 'Sidebar to Legal; spotlight on the KPI row (documents pending, critical actions, deadlines, missing docs, rights).'],
    s7: ['Close', 'End card: "From first look to final exit." — one platform for venture capital firms, shown here with XYZ Capital.'],
};
const rows = subs.map(s => ({ ...s, shot: SHOTS[s.id] || ['', ''] }));
fs.writeFileSync(path.join(DOC, 'XYZ_Capital_Narration_Script.md'), `# Venture Capital Platform — Narration Script

Demo workspace: XYZ Capital (a fictional firm using the platform).

Voice: ${manifest.voice} (macOS text-to-speech) at ${manifest.rate} words per minute · ${rows.reduce((n, r) => n + r.text.split(/\s+/).length, 0)} words · film length ${mmss(total)}

| Time | Scene | Narration |
|---|---|---|
${rows.map(r => `| ${mmss(r.start)} | ${r.shot[0]} | ${r.text} |`).join('\n')}
`);
fs.writeFileSync(path.join(DOC, 'XYZ_Capital_Storyboard.md'), `# Venture Capital Platform — Storyboard

A ${Math.round(total)}-second product film for the venture capital platform, recorded from the running application at http://localhost:3102 — the demo workspace of XYZ Capital, a fictional firm using the platform (fictional data). XYZ Capital is the client firm, not the product. Every shot is a real interaction with the live app; on-screen graphics (cursor, captions, spotlights, title cards) were added as a presentation layer at record time.

| # | Time | Scene | What is on screen | Caption | Narration |
|---|---|---|---|---|---|
${rows.map((r, i) => `| ${i + 1} | ${mmss(r.start)}–${mmss(r.end)} | ${r.shot[0]} | ${r.shot[1]} | ${({ s1: 'Dashboard', s2: 'Deal flow', s4: 'Portfolio', s5: 'Investment analytics', s6: 'Legal & operations' })[r.id] || '—'} | ${r.text} |`).join('\n')}

**Opening:** 0:00 title card "Product walkthrough — Venture capital platform", shown with XYZ Capital's demo workspace, over a soft music bed.
**Visual system:** the workspace's configured colours (XYZ Capital's palette, red #b91c1c → orange #f97316) on deep navy; lower-third captions bottom-right; persistent "Demo environment · fictional data" badge.
`);
fs.writeFileSync(path.join(DOC, 'XYZ_Capital_Feature_Checklist.md'), `# Venture Capital Platform — Feature Checklist

Demo workspace: XYZ Capital (a fictional firm using the platform).

Film: \`XYZ_Capital_Full_Walkthrough.mp4\` · ${mmss(total)} · ${v.width}×${v.height} · ${v.r_frame_rate.split('/')[0]} fps · H.264 + AAC · English subtitle track

## Demonstrated on screen
| Feature | Where | Time |
|---|---|---|
| Per-firm workspace branding (here XYZ Capital's name, colours and logo) | Throughout | ${mmss(rows[0].start)} |
| Dashboard KPIs: active pipeline, my companies, unassigned, at risk / overdue | Dashboard | ${mmss(rows[0].start)} |
| Sidebar navigation | Throughout | ${mmss(rows[1].start)} |
| Kanban deal-flow pipeline by stage, deal cards with priority/overdue flags | Deal Flow | ${mmss(rows[1].start)} |
| Company profile panel | Deal Flow | ${mmss(rows[2].start)} |
| One-click stage move (Thesis Check → Initial Screening), performed live | Deal Flow | ${mmss(rows[2].start)} |
| Portfolio table: industry, location, stage, invested, valuation, MOIC, status | Portfolio | ${mmss(rows[3].start)} |
| Returns dashboard: portfolio XIRR, blended MOIC, DPI, TVPI | Analytics | ${mmss(rows[4].start)} |
| Legal tracker KPIs | Legal | ${mmss(rows[5].start)} |

## Named in narration but not shown in this cut (time limit of 30–50 s)
Vintage analysis and team performance (Analytics, further down the page), fund operations and the audit trail. They are all working in the running app and were covered in the full-length storyboard (\`_tools/storyboard.mjs\`).

## Not demonstrated, and why
| Feature | Reason |
|---|---|
| Gmail integration / email ingestion | No Google account is connected in this demo environment. |
| Gemini AI analysis (deck analysis, IC memo, …) | No Gemini API key is configured in this demo environment. |
| News & PR monitoring | Not in this cut; in this demo the fictional company names match unrelated real businesses' headlines. |
| Sending invitations or emails | Never triggered in the film, by design. |

## Data
All companies, people and figures are fictional demo data. One live change was made on camera: one demo deal was moved from Thesis Check to Initial Screening.
`);
console.log(`\n✔ ${path.relative(process.cwd(), FINAL)} · ${mmss(total)} (${total.toFixed(1)}s) · ${v.width}x${v.height} @ ${v.r_frame_rate} · audio ${probe.streams.find(s => s.codec_type === 'audio')?.codec_name} · subs ${probe.streams.some(s => s.codec_type === 'subtitle')}`);
