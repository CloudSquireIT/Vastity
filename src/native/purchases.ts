// Acquisti (Plus, Pro, passaggio da Plus a Pro). Per ora acquisti di prova, attivi solo in modalità prova
// (?paywall); il collegamento a RevenueCat (StoreKit e Play Billing, ripristino) arriva con le chiavi.
import { Plan, clock, setPlan } from '../core/access';
import { FALLBACK_PRICES, NATIVE_CONFIGURED } from './config';
/** Diventa true quando RevenueCat è collegato davvero. */
const REVENUECAT_READY = false;

export type Product = 'plus' | 'pro' | 'upgrade';
export function price(p: Product) { return FALLBACK_PRICES[p]; }

/** Avvia l'acquisto. true = completato. */
export async function buy(p: Product): Promise<boolean> {
  // con le chiavi vere un acquisto di prova regalerebbe il piano: finché RevenueCat non è collegato, niente
  if (NATIVE_CONFIGURED && !REVENUECAT_READY) throw new Error('RevenueCat non ancora collegato');
  const plan: Plan = p === 'plus' ? 'plus' : 'pro';
  setPlan(plan);
  return true;
}
/** Ripristina gli acquisti fatti su un altro dispositivo o prima di una reinstallazione. */
export async function restore(): Promise<Plan> { return clock.plan; }
