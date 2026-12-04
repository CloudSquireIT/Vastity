# Sito di Vastity

Pagina statica (IT/EN/FR), nessuna compilazione: si pubblica copiando questa cartella così com'è.
Accanto a `index.html` va messa `privacy.html` (da `public/privacy.html`).

- `video/`, `img/`: catture reali dall'app.
- `js/gsap.min.js`, `js/ScrollTrigger.min.js`: GSAP 3, inclusi in locale (nessuna CDN).
- `js/main.js`: lingua, apertura, viaggio con il righello del tempo di luce, contatori, stelle a curvatura.
- `.tastemaker/`: regole di stile e scelte di struttura.
- `privacy.html`: informativa sulla privacy dell'app (copia di `public/privacy.html`).
- `data/`: dati aggiornabili dell'app (esopianeti, comete, galassie) con `version.json` e `.htaccess` per i CORS;
  si rigenerano con `npm run build && node scripts/site-data.mjs` e ogni mese da `.github/workflows/data-refresh.yml`.

Anteprima locale: `python3 -m http.server` dentro questa cartella.
