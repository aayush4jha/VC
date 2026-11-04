// The firm's colours as the CSS custom properties globals.css is built on.
//
// Every --primary* token, and everything in globals.css that was a literal of
// the original indigo, reads from these, so one config value recolours the
// whole interface. The original palette keeps its hand-picked light and dark
// shades; any other colour has them derived.

import { VC_CONFIG } from './vc-config';

const HEX = /^#[0-9a-f]{6}$/i;
const DEFAULT_SHADES: Record<string, { light: string; dark: string }> = {
    '#6366f1': { light: '#818cf8', dark: '#4f46e5' },
};

function safeHex(value: string, fallback: string): string {
    return HEX.test(value) ? value.toLowerCase() : fallback;
}

function rgb(hex: string): [number, number, number] {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(hex: string, toward: [number, number, number], amount: number): string {
    const out = rgb(hex).map((v, i) => Math.round(v + (toward[i] - v) * amount));
    return '#' + out.map(v => v.toString(16).padStart(2, '0')).join('');
}

/** "rgba(r, g, b, alpha)" for a brand hex colour. */
export function brandRgba(hex: string, alpha: number): string {
    return `rgba(${rgb(safeHex(hex, '#6366f1')).join(', ')}, ${alpha})`;
}

export const BRAND_PRIMARY = safeHex(VC_CONFIG.primaryColor, '#6366f1');
export const BRAND_SECONDARY = safeHex(VC_CONFIG.secondaryColor, '#8b5cf6');

/** The :root overrides injected by the root layout. Colours are validated, so nothing else can reach the stylesheet. */
export function brandCss(): string {
    const shades = DEFAULT_SHADES[BRAND_PRIMARY] ?? {
        light: mix(BRAND_PRIMARY, [255, 255, 255], 0.25),
        dark: mix(BRAND_PRIMARY, [0, 0, 0], 0.15),
    };
    return `:root{--primary:${BRAND_PRIMARY};--primary-light:${shades.light};--primary-dark:${shades.dark};`
        + `--primary-rgb:${rgb(BRAND_PRIMARY).join(', ')};--brand-secondary:${BRAND_SECONDARY};}`;
}
