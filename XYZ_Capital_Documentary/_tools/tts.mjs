// Phase 4b: the voiceover. One clip per narration line, from the macOS
// system voice, converted to 48 kHz mono WAV; their measured durations are
// what the recorder paces each beat by.
//   VOICE="Tara (English (India))" RATE=152 node tts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const SHORT = process.env.STORY === 'short';
const { ALL_BEATS } = await import(SHORT ? './storyboard-short.mjs' : './storyboard.mjs');

const require = createRequire(import.meta.url);
const FFMPEG = require('ffmpeg-static');
const FFPROBE = require('ffprobe-static').path;
const VOICE = process.env.VOICE || 'Tara (English (India))';
const RATE = process.env.RATE || '152';
const OUT = new URL(SHORT ? '../_build/audio-short/' : '../_build/audio/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });

const manifest = { voice: VOICE, rate: Number(RATE), clips: {} };
let total = 0;
for (const b of ALL_BEATS) {
    if (!b.say) continue;
    const aiff = path.join(OUT, `${b.id}.aiff`);
    const wav = path.join(OUT, `${b.id}.wav`);
    execFileSync('say', ['-v', VOICE, '-r', RATE, '-o', aiff, b.say]);
    // Resample, trim the synthesiser's leading/trailing silence, and level it.
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', aiff, '-af',
        'silenceremove=start_periods=1:start_threshold=-55dB,areverse,silenceremove=start_periods=1:start_threshold=-55dB,areverse,loudnorm=I=-17:TP=-2:LRA=9,aresample=48000',
        '-ac', '1', '-ar', '48000', '-sample_fmt', 's16', wav]);
    fs.rmSync(aiff);
    const dur = Number(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav]).toString().trim());
    manifest.clips[b.id] = { file: `${b.id}.wav`, duration: dur, text: b.say };
    total += dur;
    process.stdout.write(`  ${b.id.padEnd(10)} ${dur.toFixed(2)}s\n`);
}
manifest.totalNarration = total;
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
const words = ALL_BEATS.reduce((n, b) => n + (b.say ? b.say.split(/\s+/).length : 0), 0);
console.log(`\n${Object.keys(manifest.clips).length} clips · ${words} words · ${(total / 60).toFixed(1)} min of narration · voice ${VOICE} @ ${RATE} wpm`);
