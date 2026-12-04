// Chiavi per annunci e acquisti. Non sono segrete: finiscono comunque dentro l'app pubblicata.
// Finché sono vuote la monetizzazione resta spenta (l'app è tutta sbloccata, come prima).
// Le credenziali vere degli store (chiave .p8 di Apple, JSON di Google) vanno solo nel pannello di RevenueCat.
export const ADMOB = {
  /** Identificativi delle app AdMob (ca-app-pub-…~…): vanno anche in Info.plist e AndroidManifest. */
  iosAppId: '',
  androidAppId: '',
  /** Unità pubblicitarie «con premio» (ca-app-pub-…/…). */
  iosRewarded: '',
  androidRewarded: '',
};
export const REVENUECAT = { iosKey: '', androidKey: '' };
/** Prodotti negli store (acquisti una tantum). */
export const PRODUCTS = { plus: 'app.vastity.plus', pro: 'app.vastity.pro', upgrade: 'app.vastity.upgrade_pro' } as const;
/** Prezzi mostrati finché lo store non risponde con quelli locali. */
export const FALLBACK_PRICES = { plus: '3,99 €', pro: '6,99 €', upgrade: '2,99 €' };

/**
 * Server che rende i codici beta davvero «un uso solo» (server/redeem-worker.js). Vuoto: il codice si
 * controlla solo sul dispositivo, quindi lo stesso codice funzionerebbe su più telefoni.
 */
export const REDEEM_URL = 'https://vastity-redeem.loladventuresbusiness.workers.dev';

export const NATIVE_CONFIGURED = !!(ADMOB.iosRewarded && ADMOB.androidRewarded && REVENUECAT.iosKey && REVENUECAT.androidKey);
