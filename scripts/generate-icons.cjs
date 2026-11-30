#!/usr/bin/env node
/**
 * Génère les icônes et l'écran de démarrage LIFTR à partir du symbole
 * vectoriel (mêmes tracés que src/components/brand/Logo.tsx).
 * Prérequis : Playwright + Chromium (npm i -D playwright && npx playwright install chromium).
 * Usage : node scripts/generate-icons.cjs
 */
const path = require('node:path');
const { chromium } = require('playwright');

const VOLT = '#C5F23A';
const BLACK = '#0B0C0E';
const OUT = path.join(__dirname, '..', 'assets', 'images');

// Le contenu du symbole occupe x 9→91 et y 23,5→85 dans un repère 100×100 :
// on le recentre verticalement pour un équilibre optique.
function mark(color, { scale = 1 } = {}) {
  const t = `translate(50 50) scale(${scale}) translate(-50 -54.25)`;
  return `<g transform="${t}">
    <path d="M24 56 L50 30 L76 56" stroke="${color}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <rect x="16" y="69" width="68" height="8" rx="4" fill="${color}"/>
    <rect x="9" y="61" width="10" height="24" rx="4" fill="${color}"/>
    <rect x="81" y="61" width="10" height="24" rx="4" fill="${color}"/>
  </g>`;
}

const svg = (size, body, background) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">${background ?? ''}${body}</svg>`;

const ASSETS = [
  // iOS / icône principale : fond plein (pas de transparence, exigence App Store).
  { file: 'icon.png', size: 1024, svg: svg(1024, mark(VOLT, { scale: 0.74 }), `<rect width="100" height="100" fill="${BLACK}"/>`) },
  // Android adaptatif : symbole dans la zone sûre (66 % centraux), fond transparent.
  { file: 'android-icon-foreground.png', size: 1024, svg: svg(1024, mark(VOLT, { scale: 0.5 })), transparent: true },
  { file: 'android-icon-background.png', size: 1024, svg: svg(1024, '', `<rect width="100" height="100" fill="${BLACK}"/>`) },
  // Android 13+ icône thématique : seule la forme (alpha) compte.
  { file: 'android-icon-monochrome.png', size: 1024, svg: svg(1024, mark('#FFFFFF', { scale: 0.5 })), transparent: true },
  // Écran de démarrage : symbole seul sur fond transparent (le fond est défini dans app.json).
  { file: 'splash-icon.png', size: 1024, svg: svg(1024, mark(VOLT, { scale: 0.96 })), transparent: true },
  // Favicon web : tuile arrondie.
  { file: 'favicon.png', size: 48, svg: svg(48, mark(VOLT, { scale: 0.8 }), `<rect width="100" height="100" rx="24" fill="${BLACK}"/>`), transparent: true },
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const asset of ASSETS) {
    await page.setViewportSize({ width: asset.size, height: asset.size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${asset.svg}</body></html>`);
    await page.locator('svg').screenshot({ path: path.join(OUT, asset.file), omitBackground: !!asset.transparent });
    console.log('✓', asset.file);
  }
  await browser.close();
})();
