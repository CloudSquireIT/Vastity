// Annunci con premio. Per ora un annuncio di prova (overlay di 5 secondi), così tutto il percorso si prova
// sul web; il collegamento ad AdMob (@capacitor-community/admob, consenso GDPR e ATT) arriva con le chiavi.
import { h } from '../ui/dom';
import { tx } from '../i18n';

/** Mostra un annuncio con premio. true = guardato fino in fondo (premio da dare). */
export function showRewarded(): Promise<boolean> {
  return new Promise((resolve) => {
    let left = 5;
    const count = h('b', {}, String(left));
    const skip = h('button', { class: 'btn', onclick: () => done(false) }, tx('Chiudi senza premio', 'Close without reward', 'Fermer sans récompense', 'Cerrar sin recompensa', 'Ohne Belohnung schließen'));
    const el = h('div', { class: 'ad-test', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'ad-test-k' }, tx('Annuncio di prova', 'Test ad', 'Annonce de test', 'Anuncio de prueba', 'Testanzeige')),
      h('p', {}, tx('Qui comparirà l\'annuncio vero. Premio tra ', 'The real ad will appear here. Reward in ', 'La vraie annonce apparaîtra ici. Récompense dans ', 'Aquí aparecerá el anuncio real. Recompensa en ', 'Hier erscheint die echte Anzeige. Belohnung in '), count, ' s'),
      skip);
    document.body.append(el);
    const iv = setInterval(() => { left--; count.textContent = String(left); if (left <= 0) done(true); }, 1000);
    function done(ok: boolean) { clearInterval(iv); el.remove(); resolve(ok); }
  });
}
