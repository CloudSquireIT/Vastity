// Annunci con premio.
// - Sul telefono: AdMob (@capacitor-community/admob). All'avvio si chiede il consenso GDPR (modulo di Google
//   pubblicato in AdMob → Privacy e messaggi), poi su iPhone il permesso di tracciamento (ATT), poi si prepara
//   un annuncio. Con le unità di Google per le prove si vedono solo annunci di prova.
// - Sul web (e se AdMob non risponde in una prova): un annuncio finto di 5 secondi.
import { Capacitor } from '@capacitor/core';
import { AdMob, AdmobConsentStatus, RewardAdPluginEvents } from '@capacitor-community/admob';
import { h } from '../ui/dom';
import { tx } from '../i18n';
import { ADMOB, ADMOB_TEST } from './config';

const platform = Capacitor.getPlatform();
const native = Capacitor.isNativePlatform() && (platform === 'ios' || platform === 'android');
/** Unità con premio di questa piattaforma: la tua se configurata, altrimenti quella di prova di Google. */
const real = platform === 'ios' ? ADMOB.iosRewarded : ADMOB.androidRewarded;
const testing = !real;
const adId = real || (platform === 'ios' ? ADMOB_TEST.iosRewarded : ADMOB_TEST.androidRewarded);

let ready: Promise<boolean> | null = null;
let canRequest = false;
let privacyOptions = false;
let loaded = false;

/** Consenso, tracciamento, avvio dell'SDK e primo annuncio pronto. Si chiama una volta all'avvio. */
export function initAds(): Promise<boolean> {
  if (!native) return Promise.resolve(false);
  return ready ??= (async () => {
    try {
      let consent = await AdMob.requestConsentInfo();
      if (consent.status === AdmobConsentStatus.REQUIRED && consent.isConsentFormAvailable) consent = await AdMob.showConsentForm();
      privacyOptions = String(consent.privacyOptionsRequirementStatus) === 'REQUIRED';
      canRequest = consent.canRequestAds;
      if (platform === 'ios') {
        const t = await AdMob.trackingAuthorizationStatus();
        if (t.status === 'notDetermined') await AdMob.requestTrackingAuthorization();
      }
      await AdMob.initialize({ initializeForTesting: testing });
      if (canRequest) void preload();
      return canRequest;
    } catch (e) { console.warn('ads', e); return false; }
  })();
}

async function preload() {
  if (loaded) return true;
  try { await AdMob.prepareRewardVideoAd({ adId, isTesting: testing }); loaded = true; } catch (e) { console.warn('ads load', e); loaded = false; }
  return loaded;
}

/** Le norme europee chiedono un modo per cambiare il consenso: c'è se Google lo richiede. */
export function hasPrivacyOptions() { return privacyOptions; }
export async function openPrivacyOptions() { try { await AdMob.showPrivacyOptionsForm(); } catch (e) { console.warn('ads privacy', e); } }

export type AdResult = 'rewarded' | 'closed' | 'unavailable';

/** Mostra un annuncio con premio. 'rewarded' = guardato fino in fondo (premio da dare). */
export async function showRewarded(): Promise<AdResult> {
  if (!native) return (await fakeAd()) ? 'rewarded' : 'closed';
  if (!(await initAds()) || !(await preload())) return 'unavailable';
  return new Promise<AdResult>(async (resolve) => {
    let rewarded = false;
    const subs = await Promise.all([
      AdMob.addListener(RewardAdPluginEvents.Rewarded, () => { rewarded = true; }),
      AdMob.addListener(RewardAdPluginEvents.Dismissed, () => done()),
      AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => done(true)),
    ]);
    let finished = false;
    function done(failed = false) {
      if (finished) return;
      finished = true;
      for (const s of subs) void s.remove();
      loaded = false;
      void preload(); // il prossimo pronto per quando servirà
      resolve(rewarded ? 'rewarded' : failed ? 'unavailable' : 'closed');
    }
    try { await AdMob.showRewardVideoAd(); } catch { done(true); }
  });
}

/** Annuncio finto per il web e le prove nel browser. */
function fakeAd(): Promise<boolean> {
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
