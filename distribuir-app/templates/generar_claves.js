const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const keysDir = path.join(__dirname, 'keys');
const privPath = path.join(keysDir, 'license_private.pem');
const pubPath = path.join(keysDir, 'license_public.pem');

if (fs.existsSync(privPath) || fs.existsSync(pubPath)) {
  console.log('Las claves ya existen en admin/keys/. No se sobrescribieron para no invalidar licencias ya emitidas.');
  process.exit(0);
}

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
fs.mkdirSync(keysDir, { recursive: true });
fs.writeFileSync(privPath, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
fs.writeFileSync(pubPath, publicKey.export({ type: 'spki', format: 'pem' }));

console.log('Listo. Claves Ed25519 generadas en admin/keys/:');
console.log(' - PRIVADA (NO subir a Git ni empaquetar):', privPath);
console.log(' - PUBLICA (embebida en la app):          ', pubPath);
