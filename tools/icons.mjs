// Icônes de l'application (écran d'accueil) : la couronne de Midas, dessinée
// dans Chromium. Relancer seulement si le dessin change : node tools/icons.mjs
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
mkdirSync('assets/icons', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
const rays = Array.from({ length: 12 }, (_, i) => `<path d="M256 262 L${256 + 460 * Math.cos((i / 12) * 6.283 - 0.13)} ${262 + 460 * Math.sin((i / 12) * 6.283 - 0.13)} L${256 + 460 * Math.cos((i / 12) * 6.283 + 0.13)} ${262 + 460 * Math.sin((i / 12) * 6.283 + 0.13)} Z" fill="#ffcf3a" opacity=".16"/>`).join('');
const svg = (round, k) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%"><defs>
<radialGradient id="b" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#7a45d8"/><stop offset="1" stop-color="#24104e"/></radialGradient>
<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c0"/><stop offset=".45" stop-color="#ffcf3a"/><stop offset="1" stop-color="#c77a0a"/></linearGradient>
<clipPath id="c"><rect width="512" height="512" rx="${round}"/></clipPath></defs>
<g clip-path="url(#c)"><rect width="512" height="512" fill="url(#b)"/>${rays}
<g transform="translate(256 262) scale(${k}) translate(-256 -262)" stroke="#2a1530" stroke-linejoin="round">
<path d="M92 372 L68 176 L174 262 L256 112 L338 262 L444 176 L420 372 Z" fill="url(#g)" stroke-width="20"/>
<rect x="86" y="352" width="340" height="60" rx="18" fill="url(#g)" stroke-width="18"/>
<circle cx="68" cy="166" r="26" fill="#ffe27a" stroke-width="14"/><circle cx="256" cy="100" r="30" fill="#ffe27a" stroke-width="14"/><circle cx="444" cy="166" r="26" fill="#ffe27a" stroke-width="14"/>
<circle cx="256" cy="306" r="36" fill="#ff3a6a" stroke-width="14"/><circle cx="164" cy="318" r="24" fill="#3ad1ff" stroke-width="12"/><circle cx="348" cy="318" r="24" fill="#5aff7a" stroke-width="12"/>
</g></g></svg>`;
for (const [name, size, round, k] of [['icon-192', 192, 112, 0.9], ['icon-512', 512, 112, 0.9], ['icon-180', 180, 0, 0.84], ['icon-maskable-512', 512, 0, 0.7]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:transparent">${svg(round, k)}</body>`);
  await page.screenshot({ path: `assets/icons/${name}.png`, omitBackground: true });
}
await browser.close();
