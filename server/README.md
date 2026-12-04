# Server dei codici beta

Rende i codici beta «un uso solo» anche tra dispositivi diversi. Senza server ogni codice si controlla solo
sul telefono, quindi chi lo riceve potrebbe passarlo ad altri.

Una volta sola (account Cloudflare gratuito):

```bash
cd server
npx wrangler login
npx wrangler kv namespace create USED        # copia l'id in wrangler.toml
npx wrangler secret put CODES < /percorso/redeem-codes.json
npx wrangler deploy                          # stampa l'indirizzo, es. https://vastity-redeem.<tuo>.workers.dev
```

Poi metti l'indirizzo in `REDEEM_URL` (`src/native/config.ts`) e pubblica una nuova versione.

- Liberare un codice (es. tester che ha reinstallato l'app): `npx wrangler kv key delete --binding USED <impronta>`
- Nuovi codici: `node scripts/gen-codes.mjs <cartella fuori dal repository>`, poi di nuovo `secret put CODES`.
  Rigenerare sostituisce tutti i codici precedenti.
