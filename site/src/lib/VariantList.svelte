<script>
  // Every variant of the gene as a filterable list of links: the keyboard and
  // screen-reader route to what the domain map shows as pointer targets.
  import { CLASS_COLOR, classKey } from './colors.js';

  let { index, hrefFor, selected = null, open = $bindable(false) } = $props();
  const PAGE = 50;
  let q = $state('');
  let shown = $state(PAGE);

  const AA = { ala: 'a', arg: 'r', asn: 'n', asp: 'd', cys: 'c', gln: 'q', glu: 'e', gly: 'g', his: 'h', ile: 'i', leu: 'l',
               lys: 'k', met: 'm', phe: 'f', pro: 'p', ser: 's', thr: 't', trp: 'w', tyr: 'y', val: 'v', ter: '*' };
  const short = (p) => (p ?? '').toLowerCase().replace(/^p\./, '').replace(/[a-z]{3}/g, (m) => AA[m] ?? m);
  const classOf = (r) => (r.germ?.cv ? r.germ.cv.germ?.c ?? 'No germline classification' : r.germ ? 'UniProt' : 'TCGA only');

  // built only once the list is opened
  const rows = $derived(!open ? [] : [...index.byKey.values()].sort((a, b) => a.pos - b.pos || (a.k < b.k ? -1 : 1)).map((r) => ({
    r, cls: classOf(r),
    text: [r.p, short(r.p), r.mane, short(r.mane), r.id, r.g, r.up?.desc, r.germ?.rs && `rs${r.germ.rs}`, classOf(r)].filter(Boolean).join(' ').toLowerCase(),
  })));
  const words = $derived(q.toLowerCase().split(/\s+/).filter(Boolean));
  // a bare number is a residue, not any text that contains those digits
  const hits = $derived(rows.filter((x) => words.every((w) => (/^\d+$/.test(w) ? x.r.pos === +w : x.text.includes(w)))));
  $effect(() => { q; shown = PAGE; });
</script>

<details class="vlist" bind:open>
  <summary>List all variants <span class="muted num">({index.byKey.size.toLocaleString()})</span></summary>
  <label class="filter">
    <span>Filter</span>
    <input type="search" bind:value={q} placeholder="R1192H, 1192, pathogenic, VCV…" autocomplete="off" spellcheck="false" />
  </label>
  <p class="muted small" role="status">{hits.length.toLocaleString()} {hits.length === 1 ? 'variant' : 'variants'}</p>
  <ul>
    {#each hits.slice(0, shown) as { r, cls } (r.k)}
      <li>
        <a href={hrefFor(r)} aria-current={r.k === selected ? 'true' : undefined}>
          <i style:background={r.germ ? CLASS_COLOR[classKey(r.germ)] : CLASS_COLOR.TCGA}></i>
          <span class="mono name">{r.p ?? r.up?.desc ?? r.g ?? r.id}</span>
          <span class="muted">{cls}{#if r.som}{' · '}{r.som.n_pat} TCGA patient{r.som.n_pat === 1 ? '' : 's'}{/if}</span>
        </a>
      </li>
    {/each}
  </ul>
  {#if hits.length > shown}
    <button class="btn" onclick={() => (shown += PAGE)}>Show {Math.min(PAGE, hits.length - shown)} more</button>
  {/if}
</details>

<style>
  .vlist { margin: 10px 0 4px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; }
  .vlist[open] { padding-bottom: 12px; }
  summary { cursor: pointer; font-size: 13.5px; font-weight: 600; padding: 9px 0; }
  summary:focus-visible, a:focus-visible { outline: 2px solid var(--focus); outline-offset: 1px; border-radius: 6px; }
  .filter { display: flex; align-items: center; gap: 8px; font-size: 13px; }
  /* 16px keeps iOS from zooming the page when the field takes focus */
  input { flex: 1; min-width: 0; font: inherit; font-size: 16px; padding: 5px 10px; border: 1px solid var(--line-2); border-radius: 8px;
    background: var(--surface); color: var(--ink); }
  .small { font-size: 12px; margin: 6px 0; }
  ul { list-style: none; margin: 0 0 8px; padding: 0; max-height: 300px; overflow-y: auto; }
  a { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; min-height: 28px; padding: 2px 6px; border-radius: 6px;
    font-size: 12.5px; color: var(--ink); }
  a:hover { background: var(--bg-2); text-decoration: none; }
  a[aria-current] { background: var(--bg-2); font-weight: 600; }
  i { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .name { overflow-wrap: anywhere; }
</style>
