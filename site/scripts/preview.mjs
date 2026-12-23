// The pictures used outside the site: the link-preview card (public/preview.png,
// 1200x630) and the README screenshots. Needs a running preview server.
//   BASE=http://localhost:4173/ node scripts/preview.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:4173/';
const at = (p) => new URL(`../${p}`, import.meta.url).pathname;
mkdirSync(at('../docs/screenshots'), { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const open = async (hash, height) => {
  const p = await browser.newPage({ viewport: { width: 1440, height }, colorScheme: 'light', reducedMotion: 'reduce' });
  await p.goto(BASE + hash);
  return p;
};

const c = await open('#/compare', 700);
await c.waitForFunction(() => document.querySelectorAll('main svg').length >= 3);
await c.waitForTimeout(1500);
await c.screenshot({ path: at('../docs/screenshots/compare.png') });
await c.evaluate(() => {
  const css = (e, s) => Object.assign(e.style, s);
  const svgs = [...document.querySelectorAll('main svg')].slice(0, 3).map((s) => s.cloneNode(true));   // copies: the page relabels its own on resize
  document.body.replaceChildren();
  css(document.body, { margin: 0, width: '1200px', height: '630px', background: '#f7f5f0', color: '#1b1e24', position: 'relative', overflow: 'hidden' });
  const add = (parent, tag, text, style) => { const e = document.createElement(tag); e.textContent = text; css(e, style); parent.append(e); return e; };
  add(document.body, 'div', 'BAF-portal', { position: 'absolute', left: '60px', top: '40px', font: '700 58px var(--font)', letterSpacing: '-0.02em' });
  add(document.body, 'div', 'Human SWI/SNF (BAF) complexes: subunits, structures and disease variants',
    { position: 'absolute', left: '62px', top: '118px', font: '400 28px var(--font)', color: '#4b515c' });
  ['cBAF', 'PBAF', 'ncBAF'].forEach((name, i) => {
    const s = svgs[i], left = 60 + i * 365;
    s.querySelectorAll('.labels, .scalebar, .ghost text').forEach((e) => e.remove());      // too small to read here
    s.removeAttribute('width'); s.removeAttribute('height');
    css(s, { position: 'absolute', left: `${left - 10}px`, top: '165px', width: '400px', height: '400px' });
    document.body.append(s);
    add(document.body, 'div', name, { position: 'absolute', left: `${left}px`, top: '562px', width: '350px', textAlign: 'center', font: '600 28px var(--font)' });
  });
});
await c.screenshot({ path: at('public/preview.png'), clip: { x: 0, y: 0, width: 1200, height: 630 } });

const v = await open('#/cBAF/SMARCA4/p.Arg1192His', 1000);
await v.waitForFunction(() => +document.querySelector('.lbl.pin')?.style.opacity > 0, null, { timeout: 60000 });
await v.waitForTimeout(3000);
await v.screenshot({ path: at('../docs/screenshots/variant.png') });
await browser.close();
