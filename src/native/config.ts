import { Capacitor } from '@capacitor/core';
// Chiavi per annunci e acquisti. Non sono segrete: finiscono comunque dentro l'app pubblicata.
// Finché sono vuote la monetizzazione resta spenta (l'app è tutta sbloccata, come prima).
// Le credenziali vere degli store (chiave .p8 di Apple, JSON di Google) vanno solo nel pannello di RevenueCat.
export const ADMOB = {
  /** Identificativi delle app AdMob (ca-app-pub-…~…): vanno anche in Info.plist e AndroidManifest. */
  iosAppId: 'ca-app-pub-8796860732132748~8440545330',
  androidAppId: 'ca-app-pub-8796860732132748~6368915762',
  /** Unità pubblicitarie «con premio» (ca-app-pub-…/…). */
  iosRewarded: 'ca-app-pub-8796860732132748/9234752258',
  androidRewarded: 'ca-app-pub-8796860732132748/2415239219',
};
/** Unità di prova pubbliche di Google: mostrano solo annunci di prova (si usano finché mancano le tue). */
export const ADMOB_TEST = {
  iosAppId: 'ca-app-pub-3940256099942544~1458002511',
  androidAppId: 'ca-app-pub-3940256099942544~3347511713',
  iosRewarded: 'ca-app-pub-3940256099942544/1712485313',
  androidRewarded: 'ca-app-pub-3940256099942544/5224354917',
};
/**
 * Prova sul telefono prima della configurazione completa: true accende contatore, annunci (di prova se
 * mancano le tue unità) e piani di prova. Da lasciare false nelle versioni pubblicate.
 */
export const MONETIZATION_TEST = false;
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

/**
 * Annunci e acquisti pronti su QUESTA piattaforma: ogni piattaforma si accende da sola
 * (si può partire con Android e aggiungere iPhone quando c'è l'Apple Developer Program).
 */
const PLATFORM = Capacitor.getPlatform();
export const NATIVE_CONFIGURED = PLATFORM === 'android' ? !!(ADMOB.androidRewarded && REVENUECAT.androidKey)
  : PLATFORM === 'ios' ? !!(ADMOB.iosRewarded && REVENUECAT.iosKey) : false;
