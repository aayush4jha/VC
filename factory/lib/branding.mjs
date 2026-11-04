// Brand assets generated for a firm: the logo mark and the browser-tab icon.
//
// The mark reproduces the original login badge (initials on a rounded,
// diagonal two-colour gradient) so a firm with no logo of its own still gets
// the interface as designed, in its own colours and letters.

import fs from 'node:fs';
import path from 'node:path';

function escapeXml(s) {
    return String(s).replace(/[<>&"']/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[ch]));
}

/** Black or white, whichever reads better on the given background. */
export function contrastText(hex) {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance > 0.45 ? '#0f172a' : '#ffffff';
}

export function logoSvg({ shortName, primaryColor, secondaryColor, firmName }) {
    const text = escapeXml(shortName.slice(0, 3));
    const size = text.length >= 3 ? 19 : 22;
    const fg = contrastText(primaryColor);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56" role="img" aria-label="${escapeXml(firmName)}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${secondaryColor}"/>
      <stop offset="1" stop-color="${primaryColor}"/>
    </linearGradient>
  </defs>
  <rect width="56" height="56" rx="14" fill="url(#g)"/>
  <text x="28" y="28" dy="0.35em" text-anchor="middle" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="${size}" font-weight="800" fill="${fg}">${text}</text>
</svg>
`;
}

/** Same mark, sized for a browser tab (Next.js serves src/app/icon.svg as the favicon). */
export function iconSvg(config) {
    return logoSvg(config).replace('width="56" height="56"', 'width="32" height="32"');
}

/**
 * Writes the logo and icon into an instance. A firm-supplied logo file is
 * copied in as-is and becomes VC_CONFIG.logo; the generated mark still
 * serves as the tab icon.
 */
export function writeBrandAssets(instanceDir, config, customLogoPath) {
    const assets = path.join(instanceDir, 'public', 'assets');
    fs.mkdirSync(assets, { recursive: true });
    fs.writeFileSync(path.join(assets, 'logo.svg'), logoSvg(config));
    fs.writeFileSync(path.join(instanceDir, 'src', 'app', 'icon.svg'), iconSvg(config));

    if (customLogoPath) {
        const ext = path.extname(customLogoPath).toLowerCase();
        if (!['.svg', '.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
            throw new Error('--logo must be an .svg, .png, .jpg or .webp file');
        }
        if (!fs.existsSync(customLogoPath)) throw new Error(`--logo file not found: ${customLogoPath}`);
        const name = `logo-custom${ext}`;
        fs.copyFileSync(customLogoPath, path.join(assets, name));
        return `/assets/${name}`;
    }
    return '/assets/logo.svg';
}
