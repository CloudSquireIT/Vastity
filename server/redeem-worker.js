// Server di riscatto dei codici beta (Cloudflare Workers, piano gratuito).
// Riceve solo l'impronta del codice (h) e un identificativo casuale del dispositivo (d), mai il codice.
// - CODES (secret del Worker, o secret del Secrets Store collegato come CODES): {"<impronta>": true|false} — true = più usi; false = un uso solo
// - USED (KV): impronta → dispositivo che l'ha usata. Lo stesso dispositivo può reinserire il proprio codice.
export default {
  async fetch(req, env) {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST') return new Response('method', { status: 405, headers: cors });
    let body;
    try { body = await req.json(); } catch { return new Response('bad', { status: 400, headers: cors }); }
    const h = String(body?.h ?? ''), d = String(body?.d ?? '').slice(0, 64);
    if (!/^[0-9a-f]{64}$/.test(h) || !d) return new Response('bad', { status: 400, headers: cors });
    // CODES come secret del Worker (testo) o dal Secrets Store di Cloudflare (collegamento con .get())
    const raw = typeof env.CODES?.get === 'function' ? await env.CODES.get() : env.CODES;
    let codes = {};
    try { codes = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw ?? {}); } catch { return new Response('config', { status: 500, headers: cors }); }
    if (!(h in codes)) return new Response('invalid', { status: 404, headers: cors });
    if (codes[h] === true) return new Response('ok', { headers: cors });
    const used = await env.USED.get(h);
    if (used && used !== d) return new Response('used', { status: 409, headers: cors });
    if (!used) await env.USED.put(h, d);
    return new Response('ok', { headers: cors });
  },
};
