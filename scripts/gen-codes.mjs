// Genera i codici beta: 15 per iPhone/iPad, 15 per Android (un uso solo) e 1 personale (valido ovunque, più usi).
// Nell'app finiscono solo le impronte (SHA-256): il repository è pubblico, i codici in chiaro mai.
// Uso: node scripts/gen-codes.mjs <cartella FUORI dal repository>
//  → <cartella>/codici-beta.txt          (i codici da distribuire: conservalo, non si può rigenerare)
//  → <cartella>/redeem-codes.json        (impronte + quale ha più usi: secret CODES del server di riscatto)
//  → src/data/betaCodes.ts                (solo impronte, mescolate: da pubblicare)
import { createHash, randomInt } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2];
const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
if (!out || path.resolve(out).startsWith(ROOT)) { console.error('Indica una cartella fuori dal repository.'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });

const PEPPER = 'vastity-beta-v1';
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford: niente I, L, O, U
const code = () => 'VAST-' + Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => ABC[randomInt(32)]).join('')).join('-');
const norm = (c) => c.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
const hash = (scope, c) => createHash('sha256').update(`${PEPPER}|${scope}|${norm(c)}`).digest('hex');

const list = [
  ...Array.from({ length: 15 }, () => ({ scope: 'ios', multi: false, code: code() })),
  ...Array.from({ length: 15 }, () => ({ scope: 'android', multi: false, code: code() })),
  { scope: 'any', multi: true, code: code() },
];
for (const x of list) x.h = hash(x.scope, x.code);

const shuffled = [...list].sort(() => Math.random() - 0.5).map((x) => x.h);
fs.writeFileSync(path.join(ROOT, 'src/data/betaCodes.ts'),
  `// Generato da scripts/gen-codes.mjs: solo impronte dei codici beta (i codici non sono nel repository).\n` +
  `export const BETA_PEPPER = '${PEPPER}';\nexport const BETA_HASHES: readonly string[] = ${JSON.stringify(shuffled, null, 2).replace(/"/g, "'")};\n`);
fs.writeFileSync(path.join(out, 'redeem-codes.json'), JSON.stringify(Object.fromEntries(list.map((x) => [x.h, x.multi]))));
const fmt = (s) => list.filter((x) => x.scope === s).map((x, i) => `${String(i + 1).padStart(2)}. ${x.code}`).join('\n');
fs.writeFileSync(path.join(out, 'codici-beta.txt'),
  `CODICI BETA VASTITY — generati il ${new Date().toISOString().slice(0, 10)}. Non pubblicarli.\n\n` +
  `IL TUO CODICE (iPhone, iPad e Android, usi illimitati):\n    ${list[30].code}\n\n` +
  `iPhone / iPad (un uso ciascuno):\n${fmt('ios')}\n\nAndroid (un uso ciascuno):\n${fmt('android')}\n`);
console.log('ok:', list.length, 'codici');
