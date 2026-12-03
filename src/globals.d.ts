// Costanti inserite da Vite al momento della build (vite.config.ts → define).
declare const __APP_VERSION__: string;

// modello magnetico mondiale WMM2025 (pacchetto CommonJS senza tipi)
declare module 'magvar' {
  /** Declinazione magnetica in gradi (+ = nord magnetico a est del nord vero). Quota in km. */
  export function magvar(lat: number, lon: number, altitudeKm?: number, when?: number | Date): number;
}
