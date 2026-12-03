// Risparmio energetico e temperatura: con «Risparmio energetico» attivo o il telefono caldo, l'app
// limita i fotogrammi a ~30 al secondo e la risoluzione, così consuma meno e non si surriscalda.
// Fornisce anche la dimensione del testo scelta nelle impostazioni del telefono (accessibilità).
import { Capacitor, registerPlugin } from '@capacitor/core';
import { bus } from '../state';

interface DeviceStateInfo { lowPower: boolean; thermal: 'nominal' | 'fair' | 'serious' | 'critical'; fontScale: number }
interface DeviceStatePlugin {
  get(): Promise<DeviceStateInfo>;
  addListener(ev: 'change', cb: (d: DeviceStateInfo) => void): Promise<{ remove: () => void }>;
}
const DeviceState = registerPlugin<DeviceStatePlugin>('DeviceState');

export const power = {
  lowPower: false,
  thermal: 'nominal' as DeviceStateInfo['thermal'],
  /** Dimensione del testo di sistema (1 = normale), se nota. */
  fontScale: null as number | null,
  /** 0 = nessun risparmio, 1 = leggero (30 fps), 2 = forte (30 fps e risoluzione minima). */
  get saver() { return this.thermal === 'serious' || this.thermal === 'critical' ? 2 : this.lowPower || this.thermal === 'fair' ? 1 : 0; },
};

function apply(d: Partial<DeviceStateInfo>) {
  const before = power.saver, fs = power.fontScale;
  if (d.lowPower != null) power.lowPower = d.lowPower;
  if (d.thermal) power.thermal = d.thermal;
  if (d.fontScale != null && isFinite(d.fontScale)) power.fontScale = d.fontScale;
  if (power.saver !== before || power.fontScale !== fs) bus.emit('power', power.saver, before);
}

/** Dynamic Type su iPhone anche senza plugin: il font di sistema "body" riflette la scelta dell'utente. */
function webkitBodyScale(): number | null {
  try {
    const el = document.createElement('span');
    el.style.cssText = 'font: -apple-system-body; position: absolute; visibility: hidden';
    document.body.append(el);
    const px = parseFloat(getComputedStyle(el).fontSize);
    el.remove();
    return px && isFinite(px) && /iPhone|iPad|Macintosh/.test(navigator.userAgent) && CSS.supports('font', '-apple-system-body') ? px / 17 : null;
  } catch { return null; }
}

export function initPower() {
  if (Capacitor.isNativePlatform()) {
    DeviceState.get().then(apply).catch(() => {
      const s = webkitBodyScale(); if (s) apply({ fontScale: s });
    });
    DeviceState.addListener('change', apply).catch(() => {});
  } else {
    const s = webkitBodyScale(); if (s) apply({ fontScale: s });
    // browser con Battery API: batteria sotto il 20% e non in carica = risparmio leggero
    (navigator as any).getBattery?.().then((b: any) => {
      const upd = () => apply({ lowPower: !b.charging && b.level <= 0.2 });
      upd();
      b.addEventListener('levelchange', upd);
      b.addEventListener('chargingchange', upd);
    }).catch(() => {});
  }
}
