// Copia nel sito (site/data) i dati aggiornabili dell'app appena costruiti in dist/data:
// le app installate li confrontano con data/version.json e scaricano solo quelli cambiati
// (src/core/remote.ts). Uso: npm run build && node scripts/site-data.mjs [cartella di destinazione]
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] || 'site/data';
const files = ['version.json', 'exoplanets.json', 'deepsky.json', 'galaxy-photos.json', 'smallbodies.json'];
fs.mkdirSync(out, { recursive: true });
for (const f of files) fs.copyFileSync(path.join('dist/data', f), path.join(out, f));
// l'app (capacitor://localhost, https://localhost) legge i file da un altro dominio: servono i CORS;
// version.json non va tenuto in cache, gli altri per un giorno
fs.writeFileSync(path.join(out, '.htaccess'), `<IfModule mod_headers.c>
  Header set Access-Control-Allow-Origin "*"
  <FilesMatch "\\.json$">
    Header set Cache-Control "public, max-age=86400"
  </FilesMatch>
  <Files "version.json">
    Header set Cache-Control "no-cache"
  </Files>
</IfModule>
`);
console.log(`dati del sito in ${out}: ${files.join(', ')}`);
