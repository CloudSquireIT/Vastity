// «Segnala un problema o suggerisci un'idea»: un solo modulo per bug, nuove funzioni e modifiche.
// L'invio passa da FormSubmit (servizio che inoltra i moduli per email, senza un server nostro) e
// arriva all'indirizzo del progetto con oggetto «VASTITY Report: <oggetto>».
import { h, openSheet, closeSheet, toast } from './dom';
import { tx, lang } from '../i18n';
import { quality } from '../core/quality';
import { native } from '../core/native';
import { feel } from '../core/feel';
import { state } from '../state';

const ENDPOINT = 'https://formsubmit.co/ajax/danimanci@outlook.it';
export const APP_VERSION = __APP_VERSION__;

type Kind = 'bug' | 'idea' | 'change';

/** Invia una segnalazione. Restituisce true se il servizio l'ha accettata. */
export async function sendReport(fields: Record<string, string>, subject: string): Promise<boolean> {
  const r = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ _subject: `VASTITY Report: ${subject}`, _template: 'table', _captcha: 'false', ...fields }),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok && (j.success === true || j.success === 'true');
}

export function openFeedback() {
  const kinds: [Kind, string, string][] = [
    ['bug', tx('Qualcosa non funziona', 'Something is broken', 'Quelque chose ne marche pas', 'Algo no funciona', 'Etwas funktioniert nicht'), '⚠︎'],
    ['idea', tx('Ho un\'idea', 'I have an idea', 'J\'ai une idée', 'Tengo una idea', 'Ich habe eine Idee'), '✦'],
    ['change', tx('Cambierei qualcosa', 'I\'d change something', 'Je changerais quelque chose', 'Cambiaría algo', 'Ich würde etwas ändern'), '↻'],
  ];
  const sel = new Set<Kind>(['bug']);
  const kindRow = h('div', { class: 'fb-kinds', role: 'group', 'aria-label': tx('Tipo di segnalazione', 'Report type', 'Type de signalement', 'Tipo de aviso', 'Art der Meldung') });
  const field = (label: string, el: HTMLElement, hint?: string) => h('label', { class: 'fb-field' }, h('span', { class: 'fb-l' }, label), el, hint ? h('span', { class: 'fb-h' }, hint) : null);
  const input = (id: string, ph: string, type = 'text') => h('input', { id, type, class: 'txt', placeholder: ph, autocomplete: type === 'email' ? 'email' : 'off' }) as HTMLInputElement;
  const area = (id: string, ph: string, rows = 3) => h('textarea', { id, class: 'txt', rows, placeholder: ph }) as HTMLTextAreaElement;
  const select = (id: string, opts: [string, string][]) => h('select', { id, class: 'txt' }, ...opts.map(([v, l]) => h('option', { value: v }, l))) as HTMLSelectElement;

  const subject = input('fb-subject', tx('In breve: cosa succede o cosa vorresti?', 'In short: what happens or what would you like?', 'En bref : que se passe-t-il ou que voudriez-vous ?', 'En pocas palabras: ¿qué pasa o qué te gustaría?', 'Kurz gesagt: Was passiert oder was wünschst du dir?'));
  const desc = area('fb-desc', tx('Raccontaci tutto quello che ti sembra utile.', 'Tell us anything that seems useful.', 'Dites-nous tout ce qui vous semble utile.', 'Cuéntanos todo lo que te parezca útil.', 'Erzähl uns alles, was dir nützlich erscheint.'), 4);
  const areaSel = select('fb-area', [
    ['sky', tx('Cielo', 'Sky', 'Ciel', 'Cielo', 'Himmel')], ['ship', tx('Navicella', 'Spaceship', 'Vaisseau', 'Nave', 'Raumschiff')], ['search', tx('Ricerca e schede', 'Search and cards', 'Recherche et fiches', 'Búsqueda y fichas', 'Suche und Karten')],
    ['missions', tx('Missioni, tour e diario', 'Missions, tours and log', 'Missions, visites et journal', 'Misiones, visitas y diario', 'Missionen, Touren und Tagebuch')], ['tonight', tx('Stasera e avvisi', 'Tonight and alerts', 'Ce soir et alertes', 'Esta noche y avisos', 'Heute Nacht und Hinweise')],
    ['sensors', tx('Bussola, giroscopio, realtà aumentata', 'Compass, gyroscope, AR', 'Boussole, gyroscope, RA', 'Brújula, giroscopio, RA', 'Kompass, Gyroskop, AR')], ['ui', tx('Interfaccia e grafica', 'Interface and graphics', 'Interface et graphismes', 'Interfaz y gráficos', 'Oberfläche und Grafik')],
    ['sound', tx('Suoni', 'Sound', 'Son', 'Sonido', 'Ton')], ['other', tx('Altro', 'Other', 'Autre', 'Otro', 'Sonstiges')],
  ]);
  // solo per i bug
  const steps = area('fb-steps', tx('1. Ho aperto…  2. Ho toccato…  3. …', '1. I opened…  2. I tapped…  3. …', '1. J\'ai ouvert…  2. J\'ai touché…  3. …', '1. He abierto…  2. He tocado…  3. …', '1. Ich habe … geöffnet  2. Ich habe … getippt  3. …'));
  const expected = area('fb-expected', tx('Cosa ti aspettavi, e cosa è successo invece?', 'What did you expect, and what happened instead?', 'Qu\'attendiez-vous, et que s\'est-il passé ?', '¿Qué esperabas y qué ha pasado en cambio?', 'Was hast du erwartet, und was ist stattdessen passiert?'), 2);
  const freq = select('fb-freq', [['always', tx('Sempre', 'Always', 'Toujours', 'Siempre', 'Immer')], ['sometimes', tx('A volte', 'Sometimes', 'Parfois', 'A veces', 'Manchmal')], ['once', tx('Una volta sola', 'Only once', 'Une seule fois', 'Solo una vez', 'Nur einmal')]]);
  const sev = select('fb-sev', [['blocker', tx('Non posso usare l\'app', 'I can\'t use the app', 'Je ne peux pas utiliser l\'app', 'No puedo usar la app', 'Ich kann die App nicht nutzen')], ['annoying', tx('Fastidioso', 'Annoying', 'Gênant', 'Molesto', 'Störend')], ['cosmetic', tx('Solo estetico', 'Just cosmetic', 'Juste esthétique', 'Solo estético', 'Nur optisch')]]);
  // solo per idee e modifiche
  const why = area('fb-why', tx('Perché ti sarebbe utile? Come lo useresti?', 'Why would it help? How would you use it?', 'En quoi ce serait utile ? Comment l\'utiliseriez-vous ?', '¿Por qué ayudaría? ¿Cómo lo usarías?', 'Warum würde es helfen? Wie würdest du es nutzen?'), 2);
  const prio = select('fb-prio', [['nice', tx('Sarebbe carino', 'Nice to have', 'Ce serait bien', 'Estaría bien', 'Wäre schön')], ['important', tx('Importante per me', 'Important to me', 'Important pour moi', 'Importante para mí', 'Wichtig für mich')], ['must', tx('Indispensabile', 'Essential', 'Indispensable', 'Imprescindible', 'Unverzichtbar')]]);
  const email = input('fb-email', tx('Facoltativa, se vuoi una risposta', 'Optional, if you\'d like a reply', 'Facultatif, si vous voulez une réponse', 'Opcional, si quieres una respuesta', 'Optional, falls du eine Antwort möchtest'), 'email');
  const diag = h('input', { type: 'checkbox', id: 'fb-diag', checked: true }) as HTMLInputElement;

  const bugBox = h('div', { class: 'fb-group' },
    field(tx('Come si riproduce', 'Steps to reproduce', 'Étapes pour reproduire', 'Pasos para reproducirlo', 'Schritte zum Nachstellen'), steps),
    field(tx('Atteso e ottenuto', 'Expected vs actual', 'Attendu et obtenu', 'Esperado frente a real', 'Erwartet vs. tatsächlich'), expected),
    h('div', { class: 'fb-row' }, field(tx('Quanto spesso', 'How often', 'Fréquence', 'Con qué frecuencia', 'Wie oft'), freq), field(tx('Gravità', 'Severity', 'Gravité', 'Gravedad', 'Schweregrad'), sev)));
  const ideaBox = h('div', { class: 'fb-group' },
    field(tx('Perché', 'Why', 'Pourquoi', 'Por qué', 'Warum'), why),
    field(tx('Quanto ti serve', 'How much you need it', 'À quel point c\'est utile', 'Cuánto lo necesitas', 'Wie sehr du es brauchst'), prio));
  const paintKinds = () => {
    kindRow.replaceChildren(...kinds.map(([k, label, ic]) => h('button', { type: 'button', class: 'chip fb-kind' + (sel.has(k) ? ' on' : ''), 'aria-pressed': String(sel.has(k)),
      onclick: () => { if (sel.has(k) && sel.size > 1) sel.delete(k); else sel.add(k); feel.toggle(sel.has(k)); paintKinds(); } }, h('span', { 'aria-hidden': 'true' }, ic), label)));
    bugBox.style.display = sel.has('bug') ? '' : 'none';
    ideaBox.style.display = sel.has('idea') || sel.has('change') ? '' : 'none';
  };
  paintKinds();

  const status = h('p', { class: 'fb-status muted small', role: 'status' });
  const send = h('button', { type: 'submit', class: 'btn primary block' }, tx('Invia', 'Send', 'Envoyer', 'Enviar', 'Senden')) as HTMLButtonElement;
  const form = h('form', { class: 'fb-form', novalidate: true },
    h('p', { class: 'muted' }, tx('Hai trovato un problema o hai un\'idea per migliorare Vastity? Scegli una o più voci e raccontacelo: leggiamo tutto.',
      'Found a problem or have an idea to make Vastity better? Pick one or more and tell us: we read everything.',
      'Un problème ou une idée pour améliorer Vastity ? Choisissez une ou plusieurs options et racontez-nous : nous lisons tout.', '¿Has encontrado un problema o tienes una idea para mejorar Vastity? Elige una o más opciones y cuéntanoslo: lo leemos todo.', 'Ein Problem gefunden oder eine Idee, wie Vastity besser wird? Wähle eine oder mehrere Optionen und erzähl es uns: Wir lesen alles.')),
    kindRow,
    field(tx('Oggetto', 'Subject', 'Objet', 'Asunto', 'Betreff'), subject),
    field(tx('Dove', 'Where', 'Où', 'Dónde', 'Wo'), areaSel),
    field(tx('Descrizione', 'Description', 'Description', 'Descripción', 'Beschreibung'), desc),
    bugBox, ideaBox,
    field(tx('La tua email', 'Your email', 'Votre email', 'Tu correo', 'Deine E-Mail'), email),
    h('label', { class: 'toggle' }, h('span', {}, tx('Includi informazioni tecniche (versione, dispositivo, qualità grafica)', 'Include technical details (version, device, graphics quality)', 'Inclure les infos techniques (version, appareil, qualité graphique)', 'Incluir datos técnicos (versión, dispositivo, calidad gráfica)', 'Technische Angaben mitsenden (Version, Gerät, Grafikqualität)')), diag, h('span', { class: 'switch' })),
    status, send) as HTMLFormElement;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const subj = subject.value.trim();
    if (!subj) { status.textContent = tx('Scrivi un oggetto, anche di poche parole.', 'Write a subject, even just a few words.', 'Écrivez un objet, même de quelques mots.', 'Escribe un asunto, aunque sean pocas palabras.', 'Schreib einen Betreff, auch nur ein paar Wörter.'); subject.focus(); return; }
    if (!desc.value.trim() && !steps.value.trim() && !why.value.trim()) { status.textContent = tx('Aggiungi qualche dettaglio nella descrizione.', 'Add a few details to the description.', 'Ajoutez quelques détails à la description.', 'Añade algunos detalles a la descripción.', 'Ergänze ein paar Details in der Beschreibung.'); desc.focus(); return; }
    if (email.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) { status.textContent = tx('L\'email non sembra valida.', 'That email doesn\'t look right.', 'Cet email ne semble pas valide.', 'Ese correo no parece correcto.', 'Diese E-Mail-Adresse sieht nicht richtig aus.'); email.focus(); return; }
    const k = [...sel];
    const fields: Record<string, string> = {
      Tipo: k.map((x) => ({ bug: 'Bug', idea: 'Nuova funzione', change: 'Modifica' }[x])).join(' + '),
      Area: areaSel.selectedOptions[0]?.textContent ?? '',
      Descrizione: desc.value.trim(),
    };
    if (sel.has('bug')) Object.assign(fields, { 'Passi per riprodurre': steps.value.trim(), 'Atteso / ottenuto': expected.value.trim(), Frequenza: freq.selectedOptions[0]?.textContent ?? '', Gravità: sev.selectedOptions[0]?.textContent ?? '' });
    if (sel.has('idea') || sel.has('change')) Object.assign(fields, { Motivazione: why.value.trim(), Priorità: prio.selectedOptions[0]?.textContent ?? '' });
    if (email.value) { fields.email = email.value.trim(); fields._replyto = email.value.trim(); }
    if (diag.checked) Object.assign(fields, {
      Versione: APP_VERSION, Piattaforma: native.isNative ? native.platform : 'web', Lingua: lang,
      Schermo: `${innerWidth}×${innerHeight} @${devicePixelRatio}x`, Qualità: quality.tier, Modalità: state.mode, Dispositivo: navigator.userAgent,
    });
    send.disabled = true;
    status.textContent = tx('Invio in corso…', 'Sending…', 'Envoi en cours…', 'Enviando…', 'Wird gesendet …');
    try {
      if (!(await sendReport(fields, subj))) throw new Error('rifiutato');
      feel.success();
      closeSheet();
      toast(tx('Grazie! La tua segnalazione è arrivata.', 'Thank you! Your report has been sent.', 'Merci ! Votre signalement est bien parti.', '¡Gracias! Tu aviso se ha enviado.', 'Danke! Deine Meldung wurde gesendet.'));
    } catch {
      send.disabled = false;
      feel.error();
      status.textContent = tx('Invio non riuscito: controlla la connessione e riprova.', 'Couldn\'t send: check your connection and try again.', 'Échec de l\'envoi : vérifiez la connexion et réessayez.', 'No se pudo enviar: revisa la conexión e inténtalo de nuevo.', 'Senden fehlgeschlagen: Prüfe die Verbindung und versuche es erneut.');
    }
  });
  openSheet('feedback', tx('Segnala un problema o suggerisci un\'idea', 'Report a problem or suggest an idea', 'Signaler un problème ou suggérer une idée', 'Informar de un problema o sugerir una idea', 'Problem melden oder Idee vorschlagen'), form, { wide: true });
}
