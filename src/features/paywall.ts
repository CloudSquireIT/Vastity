// Schermata di scelta quando finisce l'accesso completo, blocchi sulle funzioni e sezione «Il tuo piano»
// nelle impostazioni. Il testo segue la regola dei due piani: Plus toglie i limiti, Pro aggiunge gli strumenti.
import { h, closeSheet, openSheet, sheetOpen, toast } from '../ui/dom';
import { tx } from '../i18n';
import { FREE_EXO, Feature, MONETIZATION, can, clock, grantPass, isFull, planFor } from '../core/access';
import { hasPrivacyOptions, openPrivacyOptions, showRewarded } from '../native/ads';
import { Product, buy, price, restore } from '../native/purchases';
import { messier } from '../data/catalog';
import { deepById } from '../data/deep';
import type { ObjRef } from './objects';
import { betaUnlocked, redeemCode } from './betaCode';

export interface PaywallHost {
  /** Si è tornati all'accesso completo (annuncio o acquisto). */
  unlocked(): void;
  /** L'utente ha scelto di continuare gratis. */
  reduced(): void;
}
let host: PaywallHost = { unlocked() {}, reduced() {} };
export function initPaywall(h0: PaywallHost) { host = h0; }

const GALAXY = new Set(['s', 'e', 'i']);
/** La funzione che serve per raggiungere un oggetto (null = sempre libero). */
export function refFeature(r: ObjRef | null | undefined): Feature | null {
  if (!r) return null;
  if (r.kind === 'deep') {
    if (r.id === 'milkyway') return null;
    const d = deepById(r.id);
    return d && (d.type === 'galaxy' || d.type === 'blackhole' || d.type === 'quasar' || d.ly > 150000) ? 'deepSpace' : null;
  }
  if (r.kind === 'messier') {
    const m = messier.find((x) => x.id === r.id);
    return m && GALAXY.has(m.type) ? 'deepSpace' : null;
  }
  if (r.kind === 'exo') return r.index >= FREE_EXO ? 'allExo' : null;
  return null;
}

/** Esegue fn se la funzione è disponibile, altrimenti spiega come sbloccarla. */
export function requireFeature(f: Feature | null, fn: () => void) {
  if (!f || can(f)) { fn(); return; }
  openGate(f, fn);
}
export function requireRef(r: ObjRef | null | undefined, fn: () => void) { requireFeature(refFeature(r), fn); }

function featureName(f: Feature) {
  switch (f) {
    case 'ultra': return tx('La qualità massima', 'Maximum quality', 'La qualité maximale', 'La calidad máxima', 'Die maximale Qualität');
    case 'deepSpace': return tx('Galassie e buchi neri', 'Galaxies and black holes', 'Les galaxies et les trous noirs', 'Las galaxias y los agujeros negros', 'Galaxien und Schwarze Löcher');
    case 'allExo': return tx('Tutti gli esopianeti', 'All exoplanets', 'Toutes les exoplanètes', 'Todos los exoplanetas', 'Alle Exoplaneten');
    case 'tours': return tx('I tour guidati', 'Guided tours', 'Les visites guidées', 'Las visitas guiadas', 'Geführte Touren');
    case 'cleanShare': return tx('Le immagini senza logo', 'Images without the logo', 'Les images sans logo', 'Las imágenes sin logo', 'Bilder ohne Logo');
    case 'journal': return tx('Il diario delle osservazioni', 'The observation log', 'Le journal d\'observation', 'El diario de observación', 'Das Beobachtungstagebuch');
    case 'astrophoto': return tx('Il pianificatore di astrofotografia', 'The astrophotography planner', 'Le planificateur d\'astrophoto', 'El planificador de astrofotografía', 'Der Astrofoto-Planer');
    case 'cloud': return tx('Il backup nel cloud', 'Cloud backup', 'La sauvegarde cloud', 'La copia en la nube', 'Das Cloud-Backup');
    case 'widgets': return tx('I widget', 'Widgets', 'Les widgets', 'Los widgets', 'Die Widgets');
  }
}

const planName = (p: 'plus' | 'pro') => p === 'plus' ? 'Vastity Plus' : 'Vastity Pro';
const PLUS_PERKS = () => [
  tx('Qualità massima, senza limiti di tempo', 'Maximum quality, no time limit', 'Qualité maximale, sans limite de temps', 'Calidad máxima, sin límite de tiempo', 'Maximale Qualität ohne Zeitlimit'),
  tx('Niente pubblicità', 'No ads', 'Aucune publicité', 'Sin anuncios', 'Keine Werbung'),
  tx('Galassie, buchi neri, 6000+ esopianeti, tour guidati', 'Galaxies, black holes, 6,000+ exoplanets, guided tours', 'Galaxies, trous noirs, 6 000+ exoplanètes, visites guidées', 'Galaxias, agujeros negros, 6000+ exoplanetas, visitas guiadas', 'Galaxien, Schwarze Löcher, 6.000+ Exoplaneten, geführte Touren'),
];
const PRO_PERKS = () => [
  tx('Tutto quello che c\'è in Plus', 'Everything in Plus', 'Tout ce qu\'il y a dans Plus', 'Todo lo de Plus', 'Alles aus Plus'),
  tx('Diario, astrofotografia, widget, backup nel cloud', 'Log, astrophotography, widgets, cloud backup', 'Journal, astrophoto, widgets, sauvegarde cloud', 'Diario, astrofotografía, widgets, copia en la nube', 'Tagebuch, Astrofotografie, Widgets, Cloud-Backup'),
  tx('I contenuti futuri', 'Future content', 'Les contenus à venir', 'Los contenidos futuros', 'Zukünftige Inhalte'),
];

function planCard(p: 'plus' | 'pro', after?: () => void) {
  const owned = clock.plan === p || clock.plan === 'pro';
  const product: Product = p === 'pro' && clock.plan === 'plus' ? 'upgrade' : p;
  const label = product === 'upgrade'
    ? tx(`Passa a Pro · ${price('upgrade')}`, `Upgrade to Pro · ${price('upgrade')}`, `Passer à Pro · ${price('upgrade')}`, `Pasar a Pro · ${price('upgrade')}`, `Auf Pro upgraden · ${price('upgrade')}`)
    : `${planName(p)} · ${price(p)}`;
  return h('div', { class: `plan-card ${p}` + (owned ? ' owned' : '') },
    h('div', { class: 'plan-n' }, planName(p), owned ? h('span', { class: 'plan-tag' }, tx('Attivo', 'Active', 'Actif', 'Activo', 'Aktiv')) : null),
    h('ul', { class: 'plan-perks' }, ...(p === 'plus' ? PLUS_PERKS() : PRO_PERKS()).map((t) => h('li', {}, t))),
    owned ? null : h('button', { class: 'btn primary block', onclick: async () => {
      const ok = await buy(product);
      if (!ok) return;
      toast(tx(`Grazie! ${planName(p)} è attivo`, `Thank you! ${planName(p)} is active`, `Merci ! ${planName(p)} est actif`, `¡Gracias! ${planName(p)} está activo`, `Danke! ${planName(p)} ist aktiv`));
      closeSheet(); host.unlocked(); after?.();
    } }, label),
    h('p', { class: 'muted small' }, tx('Un solo pagamento, per sempre.', 'One payment, forever.', 'Un seul paiement, pour toujours.', 'Un solo pago, para siempre.', 'Einmal zahlen, für immer.')));
}

let gateOpen = false;
/**
 * La schermata di scelta: annuncio (30 minuti di tutto sbloccato), Plus, Pro o continua gratis.
 * Con una funzione (f) spiega cosa la sblocca; dopo lo sblocco esegue then.
 */
export function openGate(f?: Feature, then?: () => void) {
  if (!MONETIZATION) { then?.(); return; }
  let chosen = false;
  const needsPro = f ? planFor(f) === 'pro' : false;
  const lead = f
    ? h('p', {}, needsPro ? tx('Fa parte di Vastity Pro.', 'Part of Vastity Pro.', 'Fait partie de Vastity Pro.', 'Forma parte de Vastity Pro.', 'Gehört zu Vastity Pro.')
      : tx('Fa parte di Vastity Plus e Pro.', 'Part of Vastity Plus and Pro.', 'Fait partie de Vastity Plus et Pro.', 'Forma parte de Vastity Plus y Pro.', 'Gehört zu Vastity Plus und Pro.'))
    : h('p', {}, tx(
      'Il tuo tempo con tutto sbloccato per oggi è finito. Puoi continuare così, gratis:',
      'Your time with everything unlocked is over for today. You can keep it going, for free:',
      'Votre temps avec tout débloqué est terminé pour aujourd\'hui. Vous pouvez continuer ainsi, gratuitement :',
      'Tu tiempo con todo desbloqueado ha terminado por hoy. Puedes seguir así, gratis:',
      'Deine Zeit mit allem freigeschaltet ist für heute vorbei. Du kannst so weitermachen, kostenlos:'));
  const adBtn = h('button', { class: 'btn primary block gate-ad', onclick: async () => {
    adBtn.setAttribute('disabled', '');
    const res = await showRewarded();
    adBtn.removeAttribute('disabled');
    if (res === 'unavailable') { toast(tx('Nessun annuncio disponibile adesso. Riprova tra poco.', 'No ad available right now. Try again shortly.', 'Aucune annonce disponible pour le moment. Réessayez bientôt.', 'No hay anuncios disponibles ahora. Inténtalo en un momento.', 'Gerade ist keine Anzeige verfügbar. Versuch es gleich noch mal.')); return; }
    if (res !== 'rewarded') { toast(tx('Annuncio non completato', 'Ad not completed', 'Annonce non terminée', 'Anuncio no completado', 'Anzeige nicht beendet')); return; }
    chosen = true;
    grantPass();
    closeSheet();
    toast(tx('30 minuti di tutto sbloccato, senza altri annunci ✨', '30 minutes with everything unlocked, no more ads ✨', '30 minutes avec tout débloqué, sans autre annonce ✨', '30 minutos con todo desbloqueado, sin más anuncios ✨', '30 Minuten alles freigeschaltet, ohne weitere Werbung ✨'));
    host.unlocked(); then?.();
  } }, tx('Guarda un annuncio · 30 minuti di tutto sbloccato', 'Watch an ad · 30 minutes of everything', 'Regarder une annonce · 30 minutes de tout', 'Ver un anuncio · 30 minutos de todo', 'Anzeige ansehen · 30 Minuten alles'));
  // le funzioni di Pro non si sbloccano con un annuncio se si ha già Plus (sarebbe confuso): resta solo l'acquisto
  const adAllowed = !(needsPro && clock.plan === 'plus');
  const freeBtn = h('button', { class: 'btn block', onclick: () => closeSheet() }, f
    ? tx('Non ora', 'Not now', 'Pas maintenant', 'Ahora no', 'Nicht jetzt')
    : tx('Continua gratis con qualità ridotta', 'Continue free with reduced quality', 'Continuer gratuitement en qualité réduite', 'Seguir gratis con calidad reducida', 'Kostenlos mit reduzierter Qualität weiter'));
  const plans = h('div', { class: 'plan-cards' }, needsPro ? null : planCard('plus', then), planCard('pro', then));
  const body = h('div', { class: 'gate' }, lead, adAllowed ? adBtn : null, plans, freeBtn,
    h('button', { class: 'link small', onclick: async () => { await restore(); toast(tx('Acquisti ripristinati', 'Purchases restored', 'Achats restaurés', 'Compras restauradas', 'Käufe wiederhergestellt')); closeSheet(); if (isFull()) host.unlocked(); } },
      tx('Ripristina acquisti', 'Restore purchases', 'Restaurer les achats', 'Restaurar compras', 'Käufe wiederherstellen')));
  gateOpen = true;
  openSheet('gate', f ? featureName(f) : tx('Vuoi continuare al massimo?', 'Keep everything at maximum?', 'Continuer au maximum ?', '¿Seguir al máximo?', 'Alles auf Maximum behalten?'), body, {
    onClose: () => { gateOpen = false; if (!chosen && !f && !isFull()) host.reduced(); },
  });
}
export function gateIsOpen() { return gateOpen && sheetOpen('gate'); }

function fmtMin(ms: number) { return Math.max(0, Math.ceil(ms / 60000)); }

/** Inserimento di un codice beta. */
export function openCodeEntry() {
  const input = h('input', { type: 'text', class: 'txt code-input', autocapitalize: 'characters', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'VAST-XXXX-XXXX-XXXX-XXXX', 'aria-label': tx('Codice', 'Code', 'Code', 'Código', 'Code') }) as HTMLInputElement;
  const msg = h('p', { class: 'muted small', role: 'status' });
  const go = h('button', { class: 'btn primary block', onclick: async () => {
    go.setAttribute('disabled', ''); msg.textContent = '…';
    const r = await redeemCode(input.value);
    go.removeAttribute('disabled');
    if (r === 'ok') {
      closeSheet();
      toast(tx('Codice valido: Vastity è tutto sbloccato ✨', 'Valid code: Vastity is fully unlocked ✨', 'Code valide : Vastity est entièrement débloqué ✨', 'Código válido: Vastity está totalmente desbloqueado ✨', 'Gültiger Code: Vastity ist komplett freigeschaltet ✨'));
      host.unlocked();
      return;
    }
    msg.textContent = r === 'used' ? tx('Questo codice è già stato usato.', 'This code has already been used.', 'Ce code a déjà été utilisé.', 'Este código ya se ha usado.', 'Dieser Code wurde bereits verwendet.')
      : r === 'offline' ? tx('Serve la connessione per controllare il codice. Riprova.', 'A connection is needed to check the code. Try again.', 'Une connexion est nécessaire pour vérifier le code. Réessayez.', 'Se necesita conexión para comprobar el código. Inténtalo de nuevo.', 'Zum Prüfen des Codes ist eine Verbindung nötig. Versuch es erneut.')
      : tx('Codice non valido.', 'Invalid code.', 'Code non valide.', 'Código no válido.', 'Ungültiger Code.');
  } }, tx('Sblocca', 'Unlock', 'Débloquer', 'Desbloquear', 'Freischalten'));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
  openSheet('code', tx('Inserisci codice', 'Enter code', 'Saisir un code', 'Introducir código', 'Code eingeben'), h('div', { class: 'gate' },
    h('p', { class: 'muted' }, tx('Hai un codice da beta tester? Inseriscilo qui per sbloccare tutto.', 'Got a beta tester code? Enter it here to unlock everything.', 'Vous avez un code de bêta-testeur ? Saisissez-le ici pour tout débloquer.', '¿Tienes un código de beta tester? Introdúcelo aquí para desbloquearlo todo.', 'Hast du einen Betatester-Code? Gib ihn hier ein, um alles freizuschalten.')),
    input, go, msg), { compact: true });
  setTimeout(() => input.focus(), 350);
}

/** Riga «Inserisci codice» nelle impostazioni (sempre visibile). */
export function codeRow(): HTMLElement {
  return h('div', { class: 'full plan-section' }, betaUnlocked()
    ? h('p', {}, h('b', {}, tx('Sbloccata con un codice beta', 'Unlocked with a beta code', 'Débloqué avec un code bêta', 'Desbloqueada con un código beta', 'Mit einem Beta-Code freigeschaltet')))
    : h('button', { class: 'btn', onclick: () => { closeSheet(); setTimeout(openCodeEntry, 300); } }, tx('Inserisci codice', 'Enter code', 'Saisir un code', 'Introducir código', 'Code eingeben')));
}

/** Sezione «Il tuo piano» nelle impostazioni. */
export function planSection(): HTMLElement | null {
  if (!MONETIZATION || betaUnlocked()) return null;
  const p = clock.plan;
  const status = p === 'pro' ? 'Vastity Pro' : p === 'plus' ? 'Vastity Plus' : clock.full
    ? tx(`Gratis · tutto sbloccato ancora per ${fmtMin(clock.remainingMs)} min`, `Free · everything unlocked for ${fmtMin(clock.remainingMs)} more min`, `Gratuit · tout débloqué encore ${fmtMin(clock.remainingMs)} min`, `Gratis · todo desbloqueado ${fmtMin(clock.remainingMs)} min más`, `Kostenlos · alles freigeschaltet noch ${fmtMin(clock.remainingMs)} Min.`)
    : tx('Gratis · qualità ridotta', 'Free · reduced quality', 'Gratuit · qualité réduite', 'Gratis · calidad reducida', 'Kostenlos · reduzierte Qualität');
  return h('div', { class: 'full plan-section' },
    h('p', {}, h('b', {}, status)),
    p === 'pro' ? null : h('button', { class: 'btn primary', onclick: () => { closeSheet(); setTimeout(() => openGate(), 300); } },
      p === 'plus' ? tx('Passa a Pro', 'Upgrade to Pro', 'Passer à Pro', 'Pasar a Pro', 'Auf Pro upgraden') : tx('Sblocca tutto', 'Unlock everything', 'Tout débloquer', 'Desbloquear todo', 'Alles freischalten')),
    h('button', { class: 'link small', onclick: async () => { await restore(); toast(tx('Acquisti ripristinati', 'Purchases restored', 'Achats restaurés', 'Compras restauradas', 'Käufe wiederhergestellt')); } },
      tx('Ripristina acquisti', 'Restore purchases', 'Restaurer les achats', 'Restaurar compras', 'Käufe wiederherstellen')),
    hasPrivacyOptions() ? h('button', { class: 'link small', onclick: () => void openPrivacyOptions() },
      tx('Privacy degli annunci', 'Ad privacy', 'Confidentialité des annonces', 'Privacidad de los anuncios', 'Datenschutz bei Anzeigen')) : null);
}
