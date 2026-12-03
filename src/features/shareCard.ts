// Cartoline da condividere: il fotogramma del cielo (o della navicella) com'è sullo schermo, con il nome
// dell'oggetto, il luogo e la data nello stile dell'app. Si condivide come immagine PNG (pannello Condividi
// su iPhone e Android, Web Share sul browser se supporta i file, altrimenti si scarica).
import { CloudSync, native } from '../core/native';
import { tx } from '../i18n';

export interface CardText {
  title: string;
  subtitle?: string;
  /** luogo · data e ora */
  meta: string;
  /** cerchio attorno all'oggetto (coordinate del canvas sorgente, in px CSS) */
  mark?: { x: number; y: number; r: number } | null;
}

const css = (v: string, fb: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || fb;

/** Compone la cartolina partendo da un canvas WebGL appena disegnato (va chiamata subito dopo il render). */
export function composeCard(src: HTMLCanvasElement, t: CardText): HTMLCanvasElement {
  const landscape = src.width >= src.height;
  const W = landscape ? 1600 : 1080, H = landscape ? 1000 : 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#05070f';
  g.fillRect(0, 0, W, H);
  // ritaglio «cover» centrato sull'oggetto se c'è, altrimenti al centro
  const s = Math.max(W / src.width, H / src.height);
  const dpr = src.width / Math.max(1, src.clientWidth || src.width);
  const fx = t.mark ? t.mark.x * dpr : src.width / 2, fy = t.mark ? t.mark.y * dpr : src.height / 2;
  let ox = W / 2 - fx * s, oy = H / 2 - fy * s;
  ox = Math.min(0, Math.max(W - src.width * s, ox));
  oy = Math.min(0, Math.max(H - src.height * s, oy));
  g.drawImage(src, ox, oy, src.width * s, src.height * s);

  // sfumature in alto e in basso per leggere i testi
  const top = g.createLinearGradient(0, 0, 0, H * 0.22);
  top.addColorStop(0, 'rgba(3,5,12,.7)'); top.addColorStop(1, 'rgba(3,5,12,0)');
  g.fillStyle = top; g.fillRect(0, 0, W, H * 0.22);
  const bot = g.createLinearGradient(0, H * 0.58, 0, H);
  bot.addColorStop(0, 'rgba(3,5,12,0)'); bot.addColorStop(1, 'rgba(3,5,12,.88)');
  g.fillStyle = bot; g.fillRect(0, H * 0.58, W, H * 0.42);

  // anello sottile attorno all'oggetto, come il marcatore dell'app
  if (t.mark) {
    const mx = t.mark.x * dpr * s + ox, my = t.mark.y * dpr * s + oy;
    const r = Math.max(26, Math.min(W * 0.2, t.mark.r * dpr * s + 18));
    g.strokeStyle = 'rgba(238,242,255,.75)'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(mx, my, r, 0, Math.PI * 2); g.stroke();
  }

  const display = css('--f-display', 'system-ui, sans-serif'), text = css('--f-text', 'system-ui, sans-serif'), mono = css('--f-mono', 'monospace');
  const pad = Math.round(W * 0.05);
  // marchio in alto a sinistra (come nell'HUD)
  g.fillStyle = 'rgba(238,242,255,.9)';
  g.font = `500 ${Math.round(W * 0.018)}px ${text}`;
  (g as any).letterSpacing = `${Math.round(W * 0.008)}px`;
  g.textBaseline = 'top';
  g.fillText('VASTITY', pad, pad);
  (g as any).letterSpacing = '0px';

  // titolo, sottotitolo e luogo/data in basso
  g.textBaseline = 'alphabetic';
  let y = H - pad;
  g.fillStyle = 'rgba(238,242,255,.72)';
  g.font = `500 ${Math.round(W * 0.017)}px ${mono}`;
  g.fillText(fit(g, t.meta, W - pad * 2), pad, y);
  y -= Math.round(W * 0.034);
  if (t.subtitle) {
    g.fillStyle = css('--accent', '#8fb4ff');
    g.font = `500 ${Math.round(W * 0.022)}px ${text}`;
    g.fillText(fit(g, t.subtitle, W - pad * 2), pad, y);
    y -= Math.round(W * 0.03);
  }
  g.fillStyle = '#eef2ff';
  g.font = `600 ${Math.round(W * (landscape ? 0.052 : 0.07))}px ${display}`;
  g.fillText(fit(g, t.title, W - pad * 2), pad, y);
  return c;
}

/** Accorcia il testo con «…» se non entra nella larghezza. */
function fit(g: CanvasRenderingContext2D, s: string, max: number) {
  if (g.measureText(s).width <= max) return s;
  while (s.length > 1 && g.measureText(s + '…').width > max) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}

/** Condivide la cartolina. true se è stata condivisa o salvata. */
export async function shareCard(card: HTMLCanvasElement, name: string): Promise<boolean> {
  const file = `${name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'vastity'}.png`;
  if (native.isNative) {
    try {
      const b64 = card.toDataURL('image/png').split(',')[1];
      const r = await CloudSync.shareFile({ name: file, base64: b64, mime: 'image/png' });
      return r.shared !== false;
    } catch { /* plugin assente: come sul web */ }
  }
  const blob = await new Promise<Blob | null>((res) => card.toBlob(res, 'image/png'));
  if (!blob) return false;
  const f = new File([blob], file, { type: 'image/png' });
  if (navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f], title: 'Vastity', text: tx('Il mio cielo su Vastity', 'My sky on Vastity', 'Mon ciel sur Vastity', 'Mi cielo en Vastity', 'Mein Himmel in Vastity') }); return true; }
    catch (e) { if ((e as Error)?.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}
