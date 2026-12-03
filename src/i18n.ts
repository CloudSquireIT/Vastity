// Lingue dell'interfaccia: italiano, inglese, francese, spagnolo, tedesco.
// La lingua si sceglie una volta all'avvio (cambiarla ricarica l'app), così anche
// i dati statici (descrizioni, eventi storici, nomi) vengono tradotti al caricamento.

export type Lang = 'it' | 'en' | 'fr' | 'es' | 'de';
export const LANGS: { id: Lang; name: string }[] = [
  { id: 'it', name: 'Italiano' },
  { id: 'en', name: 'English' },
  { id: 'fr', name: 'Français' },
  { id: 'es', name: 'Español' },
  { id: 'de', name: 'Deutsch' },
];

const KEY = 'vastity.lang';

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'it' || saved === 'en' || saved === 'fr' || saved === 'es' || saved === 'de') return saved;
  } catch { /* storage non disponibile */ }
  const nav = (typeof navigator !== 'undefined' ? navigator.languages?.[0] ?? navigator.language : 'it') || 'it';
  const l = nav.slice(0, 2).toLowerCase();
  return l === 'fr' || l === 'it' || l === 'es' || l === 'de' ? l : 'en';
}

export const lang: Lang = detect();
export const LOCALE = ({ it: 'it-IT', fr: 'fr-FR', es: 'es-ES', de: 'de-DE', en: 'en-GB' } as const)[lang];

/** Sceglie il testo nella lingua corrente (spagnolo e tedesco ripiegano sull'inglese se mancano). */
export function tx(it: string, en: string, fr: string, es?: string, de?: string): string {
  switch (lang) {
    case 'it': return it;
    case 'fr': return fr;
    case 'es': return es ?? en;
    case 'de': return de ?? en;
    default: return en;
  }
}
/** Come tx, ma da una tupla [it, en, fr, es?, de?] (dati statici). */
export const pick = (t: readonly [string, string, string, string?, string?] | readonly string[]) => tx(t[0], t[1], t[2], t[3], t[4]);

export function setLang(l: Lang) {
  try { localStorage.setItem(KEY, l); } catch { /* */ }
  location.reload();
}

/** Numero formattato nella lingua corrente. */
export function num(n: number, maxDigits = 0, minDigits = 0) {
  return n.toLocaleString(LOCALE, { maximumFractionDigits: maxDigits, minimumFractionDigits: minDigits });
}

/** Rimpiazza {chiave} nel testo. */
export function fill(s: string, p: Record<string, string | number>) {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(p[k] ?? ''));
}

if (typeof document !== 'undefined') document.documentElement.lang = lang;
