// Azioni che arrivano da fuori dell'app: Siri e Comandi rapidi, risultati di Spotlight (iOS), scorciatoie
// dell'icona (Android), tocco sul widget e link vastity://. Indicizza anche il catalogo principale in Spotlight.
import { Intents, ExternalAction, native } from '../core/native';
import { ObjRef, searchIndex } from './objects';
import { lang } from '../i18n';

export function refToId(r: ObjRef): string | null {
  if (r.kind === 'star' || r.kind === 'exo') return `${r.kind}:${r.index}`;
  if (r.kind === 'iss') return 'iss:';
  return 'id' in r ? `${r.kind}:${r.id}` : null;
}

export function idToRef(id: string): ObjRef | null {
  const i = id.indexOf(':');
  if (i < 0) return null;
  const kind = id.slice(0, i), v = id.slice(i + 1);
  if (kind === 'star' || kind === 'exo') return Number.isFinite(+v) ? ({ kind, index: +v } as ObjRef) : null;
  if (kind === 'iss') return { kind: 'iss' } as ObjRef;
  if (['body', 'moon', 'craft', 'constellation', 'deep', 'messier', 'small'].includes(kind)) return { kind, id: v } as ObjRef;
  return null;
}

export function initIntents(handle: (a: ExternalAction) => void) {
  if (!native.isNative) {
    // sul web: ?go=tonight / ?go=search&q=… (per i collegamenti salvati nella schermata Home)
    const p = new URLSearchParams(location.search);
    const go = p.get('go');
    if (go) setTimeout(() => handle({ type: go, q: p.get('q') ?? undefined, id: p.get('id') ?? undefined }), 600);
    return;
  }
  Intents.addListener('action', handle).catch(() => {});
  Intents.pending().then((r) => { if (r.action) handle(r.action); }).catch(() => {});
  setTimeout(indexSpotlight, 8000);
}

/** Spotlight: pianeti, lune, stelle con nome proprio, costellazioni, galassie e nebulose, nella lingua dell'app. */
function indexSpotlight() {
  if (native.platform !== 'ios') return;
  try {
    const items = searchIndex()
      .filter((it) => it.ref.kind !== 'exo' && (it.ref.kind !== 'star' || it.rank < 1.8))
      .slice(0, 1500)
      .map((it) => ({ id: refToId(it.ref) ?? '', title: it.name, subtitle: it.sub, keywords: it.key }))
      .filter((x) => x.id);
    const sig = `${lang}:${items.length}:2`;
    if (localStorage.getItem('vastity.spotlight') === sig) return;
    Intents.indexSpotlight({ items }).then(() => { try { localStorage.setItem('vastity.spotlight', sig); } catch { /* */ } }).catch(() => {});
  } catch { /* */ }
}
