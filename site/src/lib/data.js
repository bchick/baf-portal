// Static data loader. All files are versioned under public/data/v<date>/.
const base = import.meta.env.BASE_URL + 'data/';
const cache = new Map();

// Failed requests leave the cache, so asking again retries them.
function json(path, init) {
  if (!cache.has(path)) {
    const p = fetch(base + path, init).then(async (r) => {
      if (!r.ok) {
        const e = new Error(`${path}: HTTP ${r.status}`);
        e.updated = r.status === 404 && await versionChanged();
        throw e;
      }
      return r.json();
    });
    cache.set(path, p);
    p.catch(() => cache.delete(path));
  }
  return cache.get(path);
}

// Only the newest data version is served, so a tab left open across a deploy
// gets 404s. True when the site now serves a version other than this tab's.
let shown = null;
async function versionChanged() {
  try {
    const r = await fetch(base + 'latest.json', { cache: 'no-store' });
    return !!shown && r.ok && (await r.json()).version !== shown;
  } catch { return false; }
}

// no-cache: revalidate, or a reload could pick up the old version for 10 more minutes
export async function latest() {
  const l = await json('latest.json', { cache: 'no-cache' });
  shown = l.version;
  return l;
}
export async function complexes() { const l = await latest(); return json(l.path + 'complexes.json'); }
export async function manifest() { const l = await latest(); return json(l.path + 'manifest.json'); }
export async function refs() { const l = await latest(); return json(l.path + 'refs.json'); }
export async function cohorts() { const l = await latest(); return json(l.odbl + 'cohorts.json'); }
export async function gene(sym) { const l = await latest(); return json(l.path + sym + '.json'); }
export async function geneDetails(sym) { const l = await latest(); return json(l.path + sym + '.details.json'); }
export async function searchIndex() { const l = await latest(); return json(l.path + 'search.json'); }
export async function searchTcga() { const l = await latest(); return json(l.odbl + 'search.tcga.json'); }
export async function geneRefs(sym) { const l = await latest(); return json(l.path + sym + '.refs.json'); }
export async function tcga(sym) { const l = await latest(); return json(l.odbl + sym + '.tcga.json'); }

