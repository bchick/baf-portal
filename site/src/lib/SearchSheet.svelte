<script>
  // Search dialog (button, "/", Ctrl/Cmd+K). The variant indexes load on first open;
  // complexes and subunits can be searched before, or without, them.
  import { fade } from 'svelte/transition';
  import * as data from './data.js';
  import { href } from './router.svelte.js';
  import { colorOf, CLASS_COLOR, CLASS_ORDER } from './colors.js';
  import { reduceMotion } from './device.svelte.js';
  import { buildSearch, search, variantParts, classLabel } from './search.js';

  // `pageOf(symbol)`: route segments of the subunit's page
  let { comp, pageOf, onclose = () => {} } = $props();

  let base = $state.raw(null), tcga = $state.raw(null);
  let baseFailed = $state(false), tcgaFailed = $state(false);
  function load() {
    if (!base) { baseFailed = false; data.searchIndex().then((d) => { base = d; }).catch(() => { baseFailed = true; }); }
    if (!tcga) { tcgaFailed = false; data.searchTcga().then((d) => { tcga = d; }).catch(() => { tcgaFailed = true; }); }
  }
  load();

  let input = $state(), list = $state();
  let q = $state(''), at = $state(0);
  $effect(() => { input?.focus(); });
  const ix = $derived(buildSearch(comp, base, tcga));
  const res = $derived(search(ix, q));
  const waiting = $derived((!base && !baseFailed) || (!tcga && !tcgaFailed));

  // One flat list of options under headings, so the arrow keys run through all of it.
  const groups = $derived.by(() => {
    const g = [], more = (n) => (n ? `${n} more. Keep typing to narrow it down.` : null);
    const variants = { title: 'Variants', more: more(res.more.variants), items: res.variants.map((v) => ({
      href: href(...pageOf(v.gene), ...variantParts(v)), v })) };
    const subs = { title: 'Complexes and subunits', more: more(res.more.genes), items: [
      ...res.complexes.map((c) => ({ href: href(c.id), c })),
      ...res.genes.map((s) => ({ href: href(...pageOf(s.sym)), s }))] };
    g.push(...(res.variants[0]?.s < 1 ? [variants, subs] : [subs, variants]));
    for (const [n, c] of res.conditions.entries()) g.push({ title: c.name,
      note: n ? null : 'Under each condition: genes with at least one P/LP ClinVar variant for it',
      items: c.genes.map((x) => ({ href: href(...pageOf(x.sym)), g: x })) });
    if (res.more.conditions) g.at(-1).more = `${res.more.conditions} more conditions. Keep typing to narrow it down.`;
    let i = 0;
    return g.filter((x) => x.items.length).map((x) => ({ ...x, items: x.items.map((it) => ({ ...it, i: i++ })) }));
  });
  const flat = $derived(groups.flatMap((g) => g.items));
  const active = $derived(Math.min(at, flat.length - 1));

  function onkeydown(e) {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d && flat.length) {
      e.preventDefault();
      at = (active + d + flat.length) % flat.length;
      list?.querySelector(`#sr-${at}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && flat[active]) {
      e.preventDefault(); location.hash = flat[active].href; onclose();
    }
  }
</script>

<div class="scrim" transition:fade={{ duration: reduceMotion ? 0 : 120 }} onclick={onclose} aria-hidden="true"></div>
<div class="sheet" role="dialog" aria-modal="true" aria-label="Search" transition:fade={{ duration: reduceMotion ? 0 : 120 }}>
  <div class="bar">
    <input bind:this={input} bind:value={q} oninput={() => (at = 0)} {onkeydown} type="search" enterkeyhint="go"
           role="combobox" aria-expanded={flat.length > 0} aria-controls="search-results" aria-autocomplete="list"
           aria-activedescendant={flat.length ? `sr-${active}` : undefined} aria-label="Search subunits, variants and conditions"
           placeholder="BRG1, R1192H, Coffin-Siris…" autocomplete="off" autocapitalize="off" spellcheck="false" />
    <button class="btn" onclick={onclose} aria-label="Close search">×</button>
  </div>
  <div class="body" bind:this={list}>
    {#if baseFailed || tcgaFailed}
      <p class="msg" role="alert">{baseFailed ? 'Variants and conditions' : 'TCGA variants'} did not load, so they are not searched.
        <button class="link" onclick={load}>Retry</button></p>
    {/if}
    <div id="search-results" role="listbox" aria-label="Results">
      {#each groups as g (g.title)}
        <div role="group" aria-label={g.title}>
          <p class="head">{g.title}</p>
          {#if g.note}<p class="note">{g.note}</p>{/if}
          {#each g.items as it (it.href)}
            <a id="sr-{it.i}" role="option" aria-selected={it.i === active} tabindex="-1" href={it.href} onclick={onclose}
               onpointermove={() => (at = it.i)}>
              {#if it.c}<b>{it.c.id}</b> <span class="muted">{it.c.name}</span>
              {:else if it.s}
                <i class="sw" style:background={colorOf(it.s.sym)}></i><b>{it.s.sym}</b>
                {#if it.s.via}<span>{it.s.via}</span>{:else if it.s.common && it.s.common !== it.s.sym}<span>{it.s.common}</span>{/if}
                <span class="muted cut">{it.s.name}</span>
              {:else if it.g}
                <i class="sw" style:background={colorOf(it.g.sym)}></i><b>{it.g.sym}</b>
                <span class="muted">{it.g.n} P/LP variant{it.g.n === 1 ? '' : 's'}</span>
              {:else}
                <i class="dot" style:background={it.v.c == null ? CLASS_COLOR.TCGA : CLASS_COLOR[CLASS_ORDER[it.v.c] ?? 'Other']}></i>
                <b>{it.v.gene}</b> <span class="mono">{it.v.p ?? it.v.id}</span>
                {#if it.v.shared}<span class="mono muted">{it.v.id}</span>{/if}
                {#if it.v.s % 1}<span class="muted">MANE {it.v.mane}</span>{/if}
                <span class="muted">{[classLabel(it.v), it.v.n && `${it.v.n} TCGA patient${it.v.n === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</span>
              {/if}
            </a>
          {/each}
          {#if g.more}<p class="note">{g.more}</p>{/if}
        </div>
      {/each}
    </div>
    <p class="msg" role="status">
      {#if q.trim() && !flat.length}{waiting ? 'Loading the variant list…' : `Nothing found for “${q.trim()}”.`}
      {:else if !q.trim()}Search by subunit or alias, protein change (R1192H or p.Arg1192His), residue number, ClinVar ID or condition.{/if}
    </p>
  </div>
</div>

<style>
  .scrim { position: fixed; inset: 0; background: rgb(0 0 0 / 28%); z-index: 50; }
  .sheet { position: fixed; z-index: 51; left: 50%; top: min(12vh, 110px); translate: -50% 0; width: min(640px, calc(100vw - 24px));
    max-height: min(74vh, 640px); display: flex; flex-direction: column; background: var(--surface); color: var(--ink);
    border-radius: 16px; box-shadow: 0 12px 40px rgb(0 0 0 / 26%); overflow: hidden; }
  .bar { display: flex; gap: 10px; padding: 12px; border-bottom: 1px solid var(--line); }
  input { flex: 1; min-width: 0; font: inherit; font-size: 17px; color: var(--ink); background: var(--bg); border: 1px solid var(--line);
    border-radius: 10px; padding: 9px 12px; }
  .body { overflow: auto; padding: 4px 8px 10px; }
  .head { margin: 12px 8px 4px; font-size: 12px; font-weight: 600; color: var(--ink-3); }
  .note, .msg { margin: 2px 8px 6px; font-size: 12.5px; color: var(--ink-3); }
  .msg:empty { display: none; }
  a { display: flex; align-items: center; gap: 8px; padding: 8px; border-radius: 8px; color: var(--ink); font-size: 14px; flex-wrap: wrap; }
  a:hover { text-decoration: none; }
  a[aria-selected='true'] { background: var(--bg-2); box-shadow: inset 3px 0 0 var(--accent); }
  .cut { flex: 1 1 0; min-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sw { width: 12px; height: 12px; border-radius: 4px; flex: none; }
  .dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
  .mono { font-family: var(--mono); font-size: 13px; overflow-wrap: anywhere; }
  .link { all: unset; cursor: pointer; color: var(--accent); text-decoration: underline; }
  .link:focus-visible { outline: 2px solid var(--accent); }
  @media (max-width: 640px) { .sheet { top: 12px; max-height: calc(100dvh - 24px); } }
</style>
