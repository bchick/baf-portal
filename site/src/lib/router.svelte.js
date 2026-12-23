// Minimal hash router: #/cBAF, #/cBAF/SMARCA4, #/gene/SMARCA4/p.Arg1192His
// `bad` holds the raw path when a link has a broken %-escape and cannot be decoded.
export const route = $state({ parts: [], bad: null });

function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  try {
    route.parts = h.split('/').filter(Boolean).map(decodeURIComponent);
    route.bad = null;
  } catch {
    route.parts = [];
    route.bad = h;
  }
}

export function go(path) {
  location.hash = '#/' + path.split('/').map(encodeURIComponent).join('/');
}

export function href(...parts) {
  return '#/' + parts.map(encodeURIComponent).join('/');
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', parse);
  parse();
}
