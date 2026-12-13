/* Lista as frases faladas do ritual (falas dos passos + ritmos das 3 semanas + encerramento).
   Uso: node scripts/ritual-frases.mjs > /tmp/frases.json  (o gerador de áudio lê isso). */
import { RITUAL, ENCERRAMENTO } from '../site/assets/js/ritual-data.js';
const set = new Set();
for (const p of RITUAL) {
  set.add(p.fala);
  for (const sem of [1, 2, 3]) for (const [txt] of p.ritmo(sem)) set.add(txt);
}
set.add(ENCERRAMENTO);
console.log(JSON.stringify([...set], null, 1));
