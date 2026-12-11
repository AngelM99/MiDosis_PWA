// Genera las claves VAPID (identifican a tu servidor ante Apple/Google/Mozilla).
//
// Uso:  npm run vapid
//
// Crea dos archivos (ignorados por git, NUNCA los subas):
//   .vapid-public.txt   → clave pública (va en wrangler.toml y en src/config.js)
//   .vapid-private.txt  → clave privada (se guarda como "secret" en Cloudflare)
import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync, existsSync } from 'node:fs';

if (existsSync('.vapid-private.txt')) {
  console.error('Ya existen claves (.vapid-private.txt). Bórralas a mano si de verdad quieres generar nuevas.');
  console.error('OJO: si generas nuevas, los dispositivos ya suscritos tendrán que volver a activar las alertas.');
  process.exit(1);
}

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pub = publicKey.export({ format: 'jwk' });
const prv = privateKey.export({ format: 'jwk' });

const b64u = (b) => Buffer.from(b).toString('base64url');
const rawPublic = Buffer.concat([
  Buffer.from([0x04]),
  Buffer.from(pub.x, 'base64url'),
  Buffer.from(pub.y, 'base64url'),
]);

writeFileSync('.vapid-public.txt', b64u(rawPublic));
writeFileSync('.vapid-private.txt', prv.d);

console.log('✅ Claves generadas.\n');
console.log('Clave PÚBLICA (esta sí se puede compartir):');
console.log(b64u(rawPublic));
console.log('\nLa clave privada quedó en .vapid-private.txt (no la compartas con nadie).');
