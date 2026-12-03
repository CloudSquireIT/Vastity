// Ponte verso le funzioni native quando l'app gira dentro Capacitor (iOS/Android):
// vibrazioni e notifiche locali (anche ad app chiusa). I sensori di orientamento usano
// direttamente gli eventi della WebView (bussola vera su iOS, orientamento assoluto su Android).
// Sul web ogni funzione restituisce false/null e l'app usa le API del browser.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Geolocation } from '@capacitor/geolocation';
import { tx } from '../i18n';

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
  start(o: LiveActivitySpec & { startsIn: string; liveNow: string; finished: string; channel?: string }): Promise<{ id: string }>;
  end(): Promise<void>;
}
/** Conto alla rovescia nella Dynamic Island e sulla schermata di blocco (iOS 16.1+). */
export interface LiveActivitySpec { kind: 'iss' | 'event'; title: string; detail: string; start: number; end: number; symbol: string }
export const AppIcon = registerPlugin<AppIconPlugin>('AppIcon');
const LiveActivity = registerPlugin<LiveActivityPlugin>('LiveActivity');
let liveAvail: Promise<boolean> | null = null;
export const GlassDock = registerPlugin<GlassDockPlugin>('GlassDock');
/** Orientamento del telefono da Core Motion (iOS), riferito al nord geografico. Ogni campione dà
 *  gli assi est, nord e alto espressi nel sistema del telefono; cal: 0 scarsa … 2 alta. */
export interface MotionSample { e: number[]; n: number[]; u: number[]; cal: number }
interface MotionPlugin {
  start(): Promise<{ ok: boolean }>;
  stop(): Promise<void>;
  addListener(ev: 'motion', cb: (d: MotionSample) => void): Promise<{ remove: () => void }>;
}
export const Motion = registerPlugin<MotionPlugin>('Motion');

/** Dati del widget «Stanotte» (iOS: gruppo condiviso con l'estensione; Android: AppWidget). */
interface WidgetsPlugin { update(o: { json: string }): Promise<void> }
export const Widgets = registerPlugin<WidgetsPlugin>('Widgets');
/** Azioni da fuori dell'app: Siri/Comandi rapidi, Spotlight, widget, scorciatoie e link vastity://. */
export interface ExternalAction { type: string; q?: string; id?: string }
interface IntentsPlugin {
  pending(): Promise<{ action?: ExternalAction | null }>;
  indexSpotlight(o: { items: { id: string; title: string; subtitle: string; keywords: string }[] }): Promise<{ count: number }>;
  addListener(ev: 'action', cb: (a: ExternalAction) => void): Promise<{ remove: () => void }>;
}
export const Intents = registerPlugin<IntentsPlugin>('Intents');
/** Copia in iCloud (archivio chiave-valore) e condivisione del file di backup. */
interface CloudSyncPlugin {
  get(): Promise<{ json?: string | null; available: boolean }>;
  set(o: { json: string }): Promise<void>;
  shareFile(o: { name: string; text?: string; base64?: string; mime?: string }): Promise<{ shared: boolean }>;
  addListener(ev: 'change', cb: (d: { json: string }) => void): Promise<{ remove: () => void }>;
}
export const CloudSync = registerPlugin<CloudSyncPlugin>('CloudSync');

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
  /** Posizione dal GPS. Nell'app nativa usa il permesso di sistema (col nome «Vastity», non «localhost»).
   *  `precise`: GPS vero (pochi metri) invece della posizione approssimativa; `ask`: può mostrare la
   *  richiesta di permesso (solo da un gesto dell'utente o al primo avvio). */
  async position(o: { precise?: boolean; ask?: boolean } = {}): Promise<{ lat: number; lon: number; alt: number; acc: number } | null> {
    const precise = o.precise !== false;
    const opts = { enableHighAccuracy: precise, timeout: precise ? 20000 : 12000, maximumAge: precise ? 30000 : 300000 };
    try {
      if (isNative) {
        let p = await Geolocation.checkPermissions();
        if (p.location !== 'granted' && p.coarseLocation !== 'granted') {
          if (o.ask === false) return null;
          p = await Geolocation.requestPermissions({ permissions: [precise ? 'location' : 'coarseLocation'] });
          if (p.location !== 'granted' && p.coarseLocation !== 'granted') return null;
        }
        const c = (await Geolocation.getCurrentPosition(opts)).coords;
        return { lat: c.latitude, lon: c.longitude, alt: c.altitude ?? 0, acc: c.accuracy ?? 0 };
      }
      if (!navigator.geolocation) return null;
      if (o.ask === false && navigator.permissions) {
        try { if ((await navigator.permissions.query({ name: 'geolocation' as PermissionName })).state !== 'granted') return null; } catch { /* */ }
      }
      return await new Promise((res) => navigator.geolocation.getCurrentPosition(
        (q) => res({ lat: q.coords.latitude, lon: q.coords.longitude, alt: q.coords.altitude ?? 0, acc: q.coords.accuracy ?? 0 }), () => res(null), opts));
    } catch { return null; }
  },
  /** Stato del permesso di posizione, senza chiederlo. */
  async locationPermission(): Promise<'granted' | 'denied' | 'prompt'> {
    try {
      if (isNative) {
        const p = await Geolocation.checkPermissions();
        return p.location === 'granted' || p.coarseLocation === 'granted' ? 'granted' : p.location === 'denied' ? 'denied' : 'prompt';
      }
      if (!navigator.permissions) return 'prompt';
      const s = (await navigator.permissions.query({ name: 'geolocation' as PermissionName })).state;
      return s === 'granted' ? 'granted' : s === 'denied' ? 'denied' : 'prompt';
    } catch { return 'prompt'; }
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
    if (!isNative) return Promise.resolve(false);
    // Android: notifica con il conto alla rovescia, dipende dal permesso delle notifiche (può cambiare)
    if (Capacitor.getPlatform() === 'android') return LiveActivity.available().then((r) => r.available).catch(() => false);
    liveAvail ??= LiveActivity.available().then((r) => r.available).catch(() => false);
    return liveAvail;
  },
  /** Avvia il conto alla rovescia nella Dynamic Island (sostituisce quello precedente). */
  async startLiveActivity(spec: LiveActivitySpec, labels: { startsIn: string; liveNow: string; finished: string }): Promise<boolean> {
    if (!(await this.liveActivityAvailable())) return false;
    try { await LiveActivity.start({ ...spec, ...labels, channel: tx('Conto alla rovescia', 'Countdown', 'Compte à rebours', 'Cuenta atrás', 'Countdown') }); return true; } catch { return false; }
  },
  async endLiveActivity() { if (isNative) await LiveActivity.end().catch(() => {}); },

};
