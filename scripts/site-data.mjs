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
// i file passano anche da file.php, che imposta l'intestazione CORS via PHP (Aruba e altri hosting
// condivisi non sempre applicano mod_headers dal .htaccess)
fs.writeFileSync(path.join(out, 'file.php'), `<?php
// Vastity: serve i dati aggiornabili dell'app con l'intestazione CORS.
$files = [${files.map((f) => `'${f}'`).join(', ')}];
$f = isset($_GET['f']) ? $_GET['f'] : '';
if (!in_array($f, $files, true) || !is_file(__DIR__ . '/' . $f)) { http_response_code(404); exit; }
header('Access-Control-Allow-Origin: *');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: ' . ($f === 'version.json' ? 'no-cache' : 'public, max-age=86400'));
readfile(__DIR__ . '/' . $f);
`);
console.log(`dati del sito in ${out}: ${files.join(', ')}`);
