// Ponte verso le funzioni native quando l'app gira dentro Capacitor (iOS/Android):
// vibrazioni e notifiche locali (anche ad app chiusa). I sensori di orientamento usano
// direttamente gli eventi della WebView (bussola vera su iOS, orientamento assoluto su Android).
// Sul web ogni funzione restituisce false/null e l'app usa le API del browser.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Geolocation } from '@capacitor/geolocation';

const isNative = Capacitor.isNativePlatform();

// plugin nativi di Vastity (solo iOS, nel progetto Xcode): icona alternativa e dock in vetro liquido
interface AppIconPlugin { set(o: { name: string }): Promise<void>; get(): Promise<{ name: string }> }
export interface DockItemSpec { id: string; title: string; symbol: string; accent?: boolean }
interface GlassDockPlugin {
  show(o: { items: DockItemSpec[] }): Promise<void>;
  setVisible(o: { visible: boolean }): Promise<void>;
  hide(): Promise<void>;
  addListener(ev: 'tap', cb: (d: { id: string }) => void): Promise<{ remove: () => void }>;
}
interface LiveActivityPlugin {
  available(): Promise<{ available: boolean }>;
  start(o: LiveActivitySpec & { startsIn: string; liveNow: string; finished: string }): Promise<{ id: string }>;
  end(): Promise<void>;
}
/** Conto alla rovescia nella Dynamic Island e sulla schermata di blocco (iOS 16.1+). */
export interface LiveActivitySpec { kind: 'iss' | 'event'; title: string; detail: string; start: number; end: number; symbol: string }
export const AppIcon = registerPlugin<AppIconPlugin>('AppIcon');
const LiveActivity = registerPlugin<LiveActivityPlugin>('LiveActivity');
let liveAvail: Promise<boolean> | null = null;
export const GlassDock = registerPlugin<GlassDockPlugin>('GlassDock');

export interface NativeNotification { id: number; title: string; body: string; at: Date }

export const native = {
  isNative,
  platform: Capacitor.getPlatform(),
  /** Vibrazione nativa (Taptic Engine / Android); false se non disponibile. */
  haptic(kind: 'light' | 'medium' | 'success'): boolean {
    if (!isNative) return false;
    if (kind === 'success') Haptics.notification({ type: NotificationType.Success }).catch(() => {});
    else Haptics.impact({ style: kind === 'light' ? ImpactStyle.Light : ImpactStyle.Medium }).catch(() => {});
    return true;
  },
  /** Notifiche locali programmate dal sistema: arrivano anche con l'app chiusa. */
  async schedule(list: NativeNotification[]): Promise<boolean> {
    if (!isNative) return false;
    try {
      // mai chiedere il permesso da qui: lo chiede solo l'utente, toccando «Notifiche»
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return false;
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
      await LocalNotifications.schedule({ notifications: list.map((n) => ({ id: n.id, title: n.title, body: n.body, schedule: { at: n.at, allowWhileIdle: true } })) });
      return true;
    } catch { return false; }
  },
  /** Posizione dal GPS. Nell'app nativa usa il permesso di sistema (col nome «Vastity», non «localhost»). */
  async position(): Promise<{ lat: number; lon: number; alt: number } | null> {
    try {
      if (isNative) {
        const p = await Geolocation.requestPermissions({ permissions: ['coarseLocation'] });
        if (p.location !== 'granted' && p.coarseLocation !== 'granted') return null;
        const c = (await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 })).coords;
        return { lat: c.latitude, lon: c.longitude, alt: c.altitude ?? 0 };
      }
      if (!navigator.geolocation) return null;
      return await new Promise((res) => navigator.geolocation.getCurrentPosition(
        (q) => res({ lat: q.coords.latitude, lon: q.coords.longitude, alt: q.coords.altitude ?? 0 }), () => res(null),
        { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 }));
    } catch { return null; }
  },
  /** Permesso per le notifiche (promemoria di eclissi e passaggi della ISS). */
  async notificationsPermission(): Promise<boolean> {
    try {
      if (isNative) return (await LocalNotifications.requestPermissions()).display === 'granted';
      if (!('Notification' in window)) return false;
      return (await Notification.requestPermission()) === 'granted';
    } catch { return false; }
  },
  /** Le attività in tempo reale sono disponibili (app iOS 16.1+ con l'opzione attiva nelle Impostazioni)? */
  liveActivityAvailable(): Promise<boolean> {
    if (!isNative || Capacitor.getPlatform() !== 'ios') return Promise.resolve(false);
    liveAvail ??= LiveActivity.available().then((r) => r.available).catch(() => false);
    return liveAvail;
  },
  /** Avvia il conto alla rovescia nella Dynamic Island (sostituisce quello precedente). */
  async startLiveActivity(spec: LiveActivitySpec, labels: { startsIn: string; liveNow: string; finished: string }): Promise<boolean> {
    if (!(await this.liveActivityAvailable())) return false;
    try { await LiveActivity.start({ ...spec, ...labels }); return true; } catch { return false; }
  },

};
