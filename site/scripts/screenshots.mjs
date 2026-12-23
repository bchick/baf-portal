// Screenshot key routes (light/dark, desktop/phone) plus frames through the
// cartoon -> subunit transition.  Needs `npm run preview` on :4173.
//   npm run shots -- [outDir]      (default ../docs/screenshots)
//   PART=routes|cartoons|fps|errors|keys|names|phone|pin|rings|search|t1|t2|t3|t4|t5 runs one independent part, so the parts
//   can run side by side; unset runs them all. JOBS=n loads n routes at a time.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const OUT = process.argv[2] || new URL('../../docs/screenshots/', import.meta.url).pathname;
const BASE = process.env.BASE || 'http://localhost:4173/';
mkdirSync(OUT, { recursive: true });
const part = (name) => !process.env.PART || process.env.PART === name;

const ROUTES = [
  ['select', '#/', 1400, 'light'],
  ['select-dark', '#/', 1400, 'dark'],
  ['cbaf', '#/cBAF', 1400, 'light'],
  ['ncbaf', '#/ncBAF', 1400, 'light'],
  ['smarca4', '#/cBAF/SMARCA4', 1400, 'light'],
  ['arid1b-dark', '#/cBAF/ARID1B', 1400, 'dark'],
  ['pbaf', '#/PBAF', 1400, 'light'],
  ['variant', '#/gene/SMARCA4/p.Arg1192His', 1400, 'light'],
  ['compare', '#/compare', 1440, 'light'],
  ['phone-compare', '#/compare', 400, 'light'],
  ['phone-smarcb1', '#/cBAF/SMARCB1', 400, 'light'],
];

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
let bad = 0;
async function page(w, scheme) {
  const p = await browser.newPage({ viewport: { width: w, height: 1000 }, colorScheme: scheme });
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && p.errs.push(m.text()));
  return p;
}
async function shootRoute([name, hash, w, scheme]) {
  const p = await page(w, scheme);
  await p.goto(BASE + hash);
  await p.waitForTimeout(2200);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  if (p.errs.length || overflow) bad++;
  console.log(name.padEnd(16), p.errs.length ? 'ERR ' + p.errs.join(' | ') : 'ok', overflow ? 'H-OVERFLOW' : '');
  await p.close();
}
if (part('routes')) {
  const queue = [...ROUTES];
  await Promise.all(Array.from({ length: +process.env.JOBS || 1 }, async () => {
    while (queue.length) await shootRoute(queue.shift());
  }));
}

// Cartoon (2D) view of each complex.
if (part('cartoons')) for (const id of ['cBAF', 'PBAF', 'ncBAF']) {
  const p = await page(1400, 'light');
  await p.addInitScript(() => localStorage.setItem('stageMode', 'cartoon'));
  await p.goto(BASE + '#/' + id);
  await p.waitForTimeout(2200);
  const ok = await p.evaluate(() => document.querySelectorAll('.cartoon2d .piece').length > 0);
  await p.screenshot({ path: `${OUT}/cartoon-${id}.png`, fullPage: true });
  // a box with no size yet (mid-layout) must not put Infinity into the drawing
  await p.evaluate(() => { document.querySelector('.cartoon2d').style.display = 'none'; });
  await p.waitForTimeout(300);
  if (p.errs.length || !ok) bad++;
  console.log(`cartoon-${id}`.padEnd(16), p.errs.length ? 'ERR ' + p.errs.join(' | ') : ok ? 'ok' : 'NO CARTOON');
  await p.close();
}

// Failed loads: each must say so and recover, never sit on "Loading".
if (part('errors')) {
  const check = async (name, hash, setup, steps) => {
    const p = await page(1400, 'light');
    await p.addInitScript(() => localStorage.setItem('stageMode', 'cartoon'));
    let why = '';
    try {
      await setup(p);
      await p.goto(BASE + hash);
      await steps(p);
    } catch (e) { why = e.message.split('\n')[0]; }
    // the browser logs each blocked request; only script errors count here
    const errs = p.errs.filter((m) => !/Failed to load resource/.test(m));
    if (why || errs.length) bad++;
    console.log(`fail: ${name}`.padEnd(24), [why, ...errs].filter(Boolean).join(' | ') || 'ok');
    await p.close();
  };
  const once = (p, glob, status) => p.route(glob, (r) => r.fulfill({ status, body: '' }), { times: 1 });
  const see = (p, text) => p.getByText(text).first().waitFor({ timeout: 10000 });
  const press = (p, name) => p.getByRole('button', { name, exact: true }).first().click();
  await Promise.all([
    check('gene, then retry', '#/cBAF/SMARCB1', (p) => once(p, '**/SMARCB1.json', 500), async (p) => {
      await see(p, 'SMARCB1 variants did not load'); await press(p, 'Retry'); await see(p, 'ClinVar & UniProt variants');
    }),
    check('TCGA, then retry', '#/cBAF/SMARCB1', (p) => once(p, '**/SMARCB1.tcga.json', 500), async (p) => {
      await see(p, 'TCGA mutations did not load'); await press(p, 'Retry'); await see(p, 'Protein-affecting mutations');
    }),
    check('base data, then retry', '#/', (p) => once(p, '**/complexes.json', 503), async (p) => {
      await see(p, 'The data did not load'); await press(p, 'Retry'); await see(p, 'Choose a complex');
    }),
    check('new version deployed', '#/cBAF', async (p) => {
      let n = 0;
      await p.route('**/latest.json', (r) => (n++ ? r.fulfill({ json: { version: 'next' } }) : r.continue()));
      await p.route('**/SMARCB1.json', (r) => r.fulfill({ status: 404, body: '' }));
    }, async (p) => {
      await p.locator('a.member', { hasText: 'SMARCB1' }).click();
      await see(p, 'The site has new data since you opened this page'); await p.unrouteAll();
      await press(p, 'Reload'); await see(p, 'ClinVar & UniProt variants');
    }),
    check('missing JS chunk', '#/cBAF', (p) => p.route(/assets\/PBAF-.*\.js/, (r) => r.fulfill({ status: 404, body: '' })),
      async (p) => { await p.evaluate(() => { location.hash = '#/PBAF'; }); await see(p, 'Part of the page did not load'); }),
    check('missing search chunk', '#/cBAF', (p) => p.route(/assets\/SearchSheet-.*\.js/, (r) => r.fulfill({ status: 404, body: '' })),
      async (p) => {
        await press(p, 'Search'); await see(p, 'Part of the page did not load');
        await p.keyboard.press('Escape'); await p.waitForFunction(() => location.hash === '#/');   // keys still work
      }),
    // GBM and LGG share cBioPortal's cancer_type; both must get a row
    check('studies sharing a type', '#/cBAF/SMARCB1', (p) => p.route('**/SMARCB1.tcga.json', async (r) => {
      const j = await (await r.fetch()).json();
      for (const s of ['gbm', 'lgg']) Object.assign(j.per_study[`${s}_tcga_pan_can_atlas_2018`], { k: 200 });
      await r.fulfill({ json: j });
    }), async (p) => { for (const c of ['GBM', 'LGG']) await p.locator('.studies .ct', { hasText: c }).waitFor({ timeout: 10000 }); }),
    // opened directly, and reached from a working page; both must recover
    check('malformed link', '#/cBAF/%E0%A4%A', async () => {}, async (p) => {
      await see(p, 'No page at'); await p.getByRole('link', { name: 'Go to cBAF' }).click(); await see(p, 'Defined by');
      await p.evaluate(() => { location.hash = '#/cBAF/%'; }); await see(p, 'No page at');
    }),
  ]);
}

// Esc closes the Citations sheet first, and only then leaves the subunit.
if (part('keys')) {
  const p = await page(1400, 'light');
  await p.addInitScript(() => localStorage.setItem('stageMode', 'cartoon'));
  await p.goto(BASE + '#/cBAF/SMARCB1');
  await p.getByRole('button', { name: 'Citations', exact: true }).click();
  const close = p.getByRole('button', { name: 'Close citations' });
  await close.waitFor();
  await p.keyboard.press('Escape');
  const shut = await close.waitFor({ state: 'detached', timeout: 3000 }).then(() => true, () => false);
  const first = await p.evaluate(() => location.hash);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
  const second = await p.evaluate(() => location.hash);
  const ok = shut && first === '#/cBAF/SMARCB1' && second === '#/cBAF' && !p.errs.length;
  if (!ok) bad++;
  console.log('esc in citations'.padEnd(16), ok ? 'ok' : `FAIL closed=${shut}, then ${first}, then ${second} ${p.errs.join(' | ')}`);
  await p.close();
}

// Keyboard only: open the variant list, filter it, follow a link.
if (part('keys')) {
  const p = await page(1400, 'light');
  await p.addInitScript(() => localStorage.setItem('stageMode', 'cartoon'));
  await p.goto(BASE + '#/cBAF/SMARCA4');
  await p.locator('.vlist summary').focus();
  await p.keyboard.press('Enter');
  await p.keyboard.press('Tab');
  await p.keyboard.type('r1192h');
  await p.waitForTimeout(300);
  const n = await p.locator('.vlist li').count();
  await p.locator('.vlist li a').first().focus();
  await p.keyboard.press('Enter');
  await p.locator('article.mp').waitFor({ timeout: 5000 }).catch(() => {});
  const h = await p.evaluate(() => location.hash);
  const ok = n >= 1 && n < 5 && h.startsWith('#/cBAF/SMARCA4/p.Arg1192His') && !p.errs.length;
  if (!ok) bad++;
  console.log('variant list'.padEnd(16), ok ? 'ok' : `FAIL ${n} hits, ${h} ${p.errs.join(' | ')}`);
  await p.close();
}

// A phone gets the cartoon: no 3D downloads, no frames while idle, no overflow,
// and 3D still works when asked for.
if (part('phone')) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const errs = [], got = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('request', (r) => got.push(r.url()));
  await p.addInitScript(() => {
    window.frames_ = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => raf((t) => { window.frames_++; f(t); });
  });
  const why = [];
  for (const hash of ['#/', '#/cBAF', '#/cBAF/SMARCA4', '#/cBAF/SMARCA4/p.Arg1192His']) {
    await p.goto(BASE + hash);
    await p.locator('.cartoon2d .piece').first().waitFor({ timeout: 15000 });
    await p.waitForTimeout(2500);
    const n = await p.evaluate(() => new Promise((res) => { const a = window.frames_; setTimeout(() => res(window.frames_ - a), 1000); }));
    if (n) why.push(`${hash}: ${n} idle frames`);
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) why.push(`${hash}: overflow`);
    await p.screenshot({ path: `${OUT}/phone-${hash.replace(/\W+/g, '_')}.png` });
  }
  // the subunit card must be on the first screen, with the zoom buttons big enough to tap
  await p.goto(BASE + '#/cBAF/SMARCA4');
  await p.getByRole('button', { name: 'Zoom in' }).waitFor();
  const top = await p.evaluate(() => { scrollTo(0, 0); return document.querySelector('.deck .panel h2').getBoundingClientRect().bottom; });
  if (top > 500) why.push(`subunit name ends ${Math.round(top)} px down`);
  const btn = await p.getByRole('button', { name: 'Zoom in' }).boundingBox();
  if (btn.width < 24 || btn.height < 24) why.push('zoom button too small');
  // bead models start with {"complex": in their chunk; tell them from cartoons by content
  const js = [...new Set(got.filter((u) => /assets\/(cBAF|PBAF|ncBAF)-.*\.js/.test(u)))];
  for (const u of js) if (/beads/.test(await (await fetch(u)).text())) why.push(`bead model fetched: ${u.split('/').pop()}`);
  if (got.some((u) => u.includes('.atoms'))) why.push('atoms fetched');
  await p.goto(BASE + '#/cBAF');
  await p.getByRole('radio', { name: '3D' }).click();
  await p.locator('.stage3d canvas').first().waitFor({ timeout: 10000 });
  await p.waitForTimeout(1500);
  if (got.some((u) => u.includes('.atoms'))) why.push('atoms fetched for touch 3D');
  await p.screenshot({ path: `${OUT}/phone-3d.png` });
  if (why.length || errs.length) bad++;
  console.log('phone'.padEnd(16), [...why, ...errs].join(' | ') || 'ok');
  await ctx.close();
}

// A variant's residue: pinned on its own chain and turned into view, or a sentence
// saying why it is not. Reduced motion, so the camera is already in place.
if (part('pin')) await Promise.all([
  ['pin-smarca4', 'cBAF/SMARCA4/p.Arg1192His', 'Arg1192', 'Residue 1192 is resolved in PDB 6LTJ.'],
  ['pin-pbaf', 'PBAF/SMARCA4/p.Arg1192His', 'Arg1192', 'Residue 1192 is resolved in PDB'],
  ['pin-gap', 'cBAF/ARID1A', null, 'is not resolved in PDB 6LTJ.', 'gap'],
  ['pin-paralog', 'cBAF/SMARCA2', null, 'models SMARCA4 here, not SMARCA2', 'any'],
  ['pin-cartoon', 'cBAF/SMARCA4/p.Arg1192His', 'Arg1192', 'Residue 1192 is resolved in PDB 6LTJ.', 'cartoon'],
].map(async ([name, path, label, text, how]) => {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage(), why = [];
  p.on('pageerror', (e) => why.push(e.message));
  if (how === 'cartoon') await p.addInitScript(() => localStorage.getItem('stageView') ?? localStorage.setItem('stageView', 'cartoon'));
  if (how === 'gap' || how === 'any') {     // take a variant from the data, which changes weekly
    const { version: ver } = await (await fetch(BASE + 'data/latest.json')).json();
    const gene = path.split('/')[1], all = (await (await fetch(`${BASE}data/v${ver.replace(/^v/, '')}/${gene}.json`)).json()).variants;
    const x = all.find((r) => /^p\.[A-Z][a-z]{2}\d+[A-Z][a-z]{2}$/.test(r.p ?? '') && (how === 'any' || (r.pos > 1000 && r.pos < 1100)));
    path += '/' + x.p;
  }
  try {
    await p.goto(BASE + '#/' + path);
    const note = p.locator('.numbering', { hasText: text });
    await note.waitFor({ timeout: 30000 });
    if (how === 'cartoon') await note.getByRole('button', { name: 'Show in 3D' }).click();
    if (label) {
      const pin = p.locator('.lbl.pin', { hasText: label });
      await pin.waitFor({ timeout: 30000 });
      await p.waitForFunction(() => +document.querySelector('.lbl.pin').style.opacity > 0, null, { timeout: 40000 });
      await p.waitForTimeout(1500);
      const [l, st, hidden] = await p.evaluate(() => {
        const e = document.querySelector('.lbl.pin');
        return [e.getBoundingClientRect().toJSON(), document.querySelector('.stage3d').getBoundingClientRect().toJSON(), e.dataset.hidden];
      });
      if (l.left < st.left || l.right > st.right || l.top < st.top || l.bottom > st.bottom) why.push('marker outside the stage');
      if (hidden === 'true') why.push('residue is behind other parts of the model');
    } else if (await p.locator('.lbl.pin').count()) why.push('marker drawn for a residue that is not modelled');
    await p.screenshot({ path: `${OUT}/${name}.png` });
  } catch (e) { why.push(e.message.split('\n')[0]); }
  if (why.length) bad++;
  console.log(name.padEnd(16), why.join(' | ') || 'ok');
  await ctx.close();
}));

// 3D names: each sits on its own subunit (hovering there picks it) and covers no other name.
if (part('names')) await Promise.all(['cBAF', 'PBAF', 'ncBAF'].map(async (id) => {
  const p = await page(1400, 'light'), why = [];
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.addInitScript(() => localStorage.setItem('stageView', '3d'));
  try {
    await p.goto(BASE + '#/' + id);
    const read = () => p.evaluate(() => [...document.querySelectorAll('.lbl:not(.pin)')].filter((e) => +e.style.opacity > 0.9)
      .map((e) => { const r = e.getBoundingClientRect(); return { sym: e.textContent.trim(), x: r.x, y: r.y, w: r.width, h: r.height }; }));
    let was = '', names = [];
    for (let i = 0; i < 40; i++) {                 // wait until they stop moving
      await p.waitForTimeout(700); names = await read();
      const now = JSON.stringify(names.map((n) => [Math.round(n.x), Math.round(n.y)]));
      if (names.length && now === was) break; was = now;
    }
    if (names.length < 3) why.push(`${names.length} names`);
    names.forEach((a, i) => names.slice(i + 1).forEach((b) => {
      if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 2 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2) why.push(`${a.sym} overlaps ${b.sym}`);
    }));
    for (const n of names) {
      await p.mouse.move(n.x + n.w / 2, n.y + n.h / 2);
      await p.waitForFunction((s) => document.querySelector('.lbl.hot')?.textContent.trim() === s, n.sym, { timeout: 8000 })
        .catch(() => why.push(`${n.sym} is not on its subunit`));
    }
  } catch (e) { why.push(e.message.split('\n')[0]); }
  why.push(...p.errs); if (why.length) bad++;
  console.log(`names-${id}`.padEnd(16), why.join(' | ') || 'ok');
  await p.close();
}));

// Domain map: the ringed dots are the selected variant's own class, on its own residue.
if (part('rings')) await Promise.all([
  ['uncertain, hidden class', 'SMARCA4/p.Arg1192His', { up: 'c-mis', down: 'c-vus' }],
  ['pathogenic', 'SMARCA4/p.Arg1189Ter', { down: 'c-plp' }],
  ['pathogenic, ARID1B', 'ARID1B/p.Gln1492Ter', { down: 'c-plp' }],
].map(async ([name, hash, want]) => {
  const p = await page(1400, 'light'), why = [];
  await p.addInitScript(() => localStorage.setItem('stageView', 'cartoon'));
  try {
    await p.goto(BASE + '#/cBAF/' + hash);
    await p.locator('.pop.down.sel').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(2500);
    const got = await p.evaluate(() => { const g = document.querySelector('.guide').getBoundingClientRect(), mid = g.x + g.width / 2;
      return [...document.querySelectorAll('.pop.sel')].map((e) => { const h = e.querySelector('.head'), r = h.getBoundingClientRect();
        return { side: e.classList.contains('up') ? 'up' : 'down', fill: h.getAttribute('fill'), off: Math.abs(r.x + r.width / 2 - mid) }; }); });
    for (const side of ['up', 'down']) {
      const s = got.filter((x) => x.side === side);
      if (s.length !== (want[side] ? 1 : 0)) why.push(`${side}: ${s.length} ringed`);
      else if (s.length && !s[0].fill.includes(want[side])) why.push(`${side}: ringed dot is ${s[0].fill}`);
      if (s.some((x) => x.off > 1)) why.push(`${side}: ring is off its residue`);
    }
  } catch (e) { why.push(e.message.split('\n')[0]); }
  why.push(...p.errs); if (why.length) bad++;
  console.log(`rings: ${name}`.padEnd(24), why.join(' | ') || 'ok');
  await p.close();
}));

// Search: opens from the button and both shortcuts, runs from the keyboard, fits a
// phone, and still finds subunits when the indexes fail.
if (part('search')) await Promise.all([1400, 390, 'offline'].map(async (w) => {
  const ctx = await browser.newContext({ viewport: { width: +w || 1400, height: 850 }, reducedMotion: 'reduce', hasTouch: w === 390, isMobile: w === 390 });
  const p = await ctx.newPage(), why = [], got = [];
  p.on('pageerror', (e) => why.push(e.message));
  p.on('request', (r) => r.url().includes('/search.') && got.push(r.url()));
  if (w === 'offline') await p.route('**/search.*json', (r) => r.abort());
  const box = p.getByRole('combobox'), opts = p.getByRole('option'), is = (x, what) => x || why.push(what);
  try {
    await p.goto(BASE + '#/cBAF');
    await p.getByRole('button', { name: 'Search', exact: true }).click();
    await box.waitFor();
    if (w === 'offline') {
      await p.getByRole('alert').waitFor();
      await box.fill('BRG1');
      is(/SMARCA4/.test(await opts.first().innerText()), 'no subunit without the indexes');
    } else {
      const top = async (q, re, sel = opts.first()) => { await box.fill(q); await sel.waitFor(); is(re.test(await sel.innerText()), `${q}: ${await sel.innerText()}`); };
      await top('BRG1', /SMARCA4/); await top('INI1', /SMARCB1/); await top('GLTSCR1', /BICRA/);
      await box.fill('Coffin-Siris'); await p.getByText('Coffin-Siris syndrome', { exact: true }).waitFor({ timeout: 20000 });
      await p.screenshot({ path: `${OUT}/search-${w}.png` });
      await top('SMARCA4 R1192H', /p\.Arg1192His/);
      is(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'overflow');
      await box.press('Enter');
      await p.waitForFunction(() => location.hash.startsWith('#/cBAF/SMARCA4/p.Arg1192His'));
      is(!(await box.count()), 'still open after Enter');
      is(got.length === 2, `${got.length} index requests`);
      for (const k of ['/', 'Control+k']) {
        const before = await p.evaluate(() => location.hash);
        await p.keyboard.press(k); await box.waitFor();
        is((await box.inputValue()) === '', `${k} typed into the box`);
        await box.fill('SMARC'); await box.press('ArrowDown');
        is((await opts.nth(1).getAttribute('aria-selected')) === 'true', 'arrow key');
        await p.keyboard.press('Escape'); await box.waitFor({ state: 'detached' });
        is((await p.evaluate(() => location.hash)) === before, 'Esc also left the page');
      }
    }
  } catch (e) { why.push(e.message.split('\n')[0]); }
  if (why.length) bad++;
  console.log(`search-${w}`.padEnd(16), why.join(' | ') || 'ok');
  await ctx.close();
}));

// Frame rate while spinning on the select screen (real clock).
if (part('fps')) {
  const p = await page(1400, 'light');
  await p.goto(BASE + '#/');
  await p.waitForTimeout(1500);
  const fps = await p.evaluate(() => new Promise((res) => {
    let n = 0; const t0 = performance.now();
    const f = () => { n++; performance.now() - t0 < 2000 ? requestAnimationFrame(f) : res(n / 2); };
    requestAnimationFrame(f);
  }));
  console.log('spin fps'.padEnd(16), fps.toFixed(1));
  await p.close();
}

// Film strips through select -> complex -> subunit (incl. the stage -> domain
// map morph) -> back. Page time runs on Playwright's fake clock so each frame
// is taken at exactly its labelled time; screenshots are too slow under a
// software renderer for real-time labels to mean anything. Navigation uses
// hash changes (the path a click takes); data fetches get real time to finish.
async function strips(name, start, steps) {
  if (!part(name)) return;
  const p = await page(1400, 'light');
  await p.clock.install();
  await p.goto(BASE + start);
  await p.waitForTimeout(2500);
  await p.clock.pauseAt(await p.evaluate(() => Date.now() + 10000));
  async function strip(label, hash, times) {
    await p.evaluate((h) => { location.hash = h; }, hash);
    await p.waitForTimeout(400);
    let t = 0;
    for (const at of times) {
      await p.clock.runFor(at - t); t = at;
      await p.screenshot({ path: `${OUT}/${label}-${String(at).padStart(4, '0')}ms.png` });
    }
  }
  await steps(p, strip);
  if (p.errs.length) bad++;
  console.log(`transition ${name}`.padEnd(16), p.errs.length ? 'ERR ' + p.errs.join(' | ') : 'ok');
  await p.close();
}
// Each transition starts on its own page, at the route the previous one ends on.
await strips('t1', '#/', (p, strip) => strip('t1-select-to-cbaf', '#/cBAF', [120, 350, 700, 1400]));
await strips('t2', '#/cBAF', (p, strip) => strip('t2-cbaf-to-smarca4-morph', '#/cBAF/SMARCA4', [150, 450, 750, 1000, 1500]));
await strips('t3', '#/cBAF/SMARCA4', (p, strip) => strip('t3-smarca4-to-smarcb1-morph', '#/cBAF/SMARCB1', [300, 800, 1500]));
await strips('t4', '#/cBAF/SMARCB1', async (p, strip) => {
  await strip('t4-back-to-select', '#/', [300, 1400]);
});
await strips('t5', '#/', async (p) => {
  await p.hover('a.pick:nth-child(2)');
  await p.clock.runFor(250);
  await p.screenshot({ path: `${OUT}/t5-swap-to-pbaf-mid.png` });
  await p.clock.runFor(700);        // the swap takes 600 ms
  await p.screenshot({ path: `${OUT}/t5-swap-to-pbaf-end.png` });
});
await browser.close();
process.exit(bad ? 1 : 0);
