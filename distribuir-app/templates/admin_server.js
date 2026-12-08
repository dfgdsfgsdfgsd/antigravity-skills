const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const audit = require('./audit');
const conciliar = require('./conciliar');

const ADMIN_DIR = __dirname;
const KEYS_DIR = path.join(ADMIN_DIR, 'keys');
const PRIVATE_KEY_PATH = path.join(KEYS_DIR, 'license_private.pem');
const PUBLIC_KEY_PATH = path.join(KEYS_DIR, 'license_public.pem');
const ADMIN_HTML_PATH = path.join(ADMIN_DIR, 'admin.html');
const PORT = parseInt(process.env.ADMIN_PORT || '49811', 10);

function emitirLicencia(privateKeyPem, { machineId, plan = 'PRO', dias = 365 }) {
  const now = Date.now();
  const numDias = Number(dias);
  const expira = (Number.isFinite(numDias) && numDias > 0)
    ? now + numDias * 24 * 3600 * 1000
    : null;
  const payload = {
    v: 1,
    id: crypto.randomUUID(),
    machine_id: String(machineId).trim().toUpperCase(),
    plan: String(plan || 'PRO').toUpperCase(),
    emitida: now,
    expira
  };
  const data = Buffer.from(JSON.stringify(payload), 'utf8');
  const sig = crypto.sign(null, data, privateKeyPem);
  return {
    token: `${data.toString('base64url')}.${sig.toString('base64url')}`,
    payload
  };
}

function isValidMachineId(rawId) {
  const id = String(rawId || '').trim();
  return /^{{SERIAL_PREFIX}}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/i.test(id)
    || /^subi_[0-9a-f_]{8,64}$/i.test(id);
}

function sendJson(res, statusCode, body) {
  const str = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(str);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (Buffer.byteLength(body, 'utf8') > maxBytes) {
        req.destroy();
        reject(new Error('Payload demasiado grande'));
      }
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch (e) {
        reject(new Error('JSON inválido'));
      }
    });
    req.on('error', reject);
  });
}

function createAdminServer(options = {}) {
  const dataDir = options.dataDir || audit.getPaths().dataDir;
  const reportsDir = options.reportsDir || path.join(ADMIN_DIR, 'reports');
  const privateKeyPath = options.privateKeyPath || PRIVATE_KEY_PATH;
  const publicKeyPath = options.publicKeyPath || PUBLIC_KEY_PATH;

  return http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const reqUrl = parsedUrl.pathname;

    if (req.method === 'GET' && (reqUrl === '/' || reqUrl === '/admin.html')) {
      try {
        const html = fs.readFileSync(ADMIN_HTML_PATH, 'utf8');
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store'
        });
        return res.end(html);
      } catch (err) {
        res.writeHead(500);
        return res.end('Error cargando admin.html: ' + err.message);
      }
    }

    if (req.method === 'GET' && reqUrl === '/api/status') {
      const hasPrivateKey = fs.existsSync(privateKeyPath);
      const hasPublicKey = fs.existsSync(publicKeyPath);
      const sealStatus = audit.obtenerEstadoSello(dataDir);
      return sendJson(res, 200, {
        ok: true,
        canSign: hasPrivateKey,
        hasPrivateKey,
        hasPublicKey,
        sealStatus
      });
    }

    if (req.method === 'POST' && reqUrl === '/api/sign-license') {
      try {
        if (!fs.existsSync(privateKeyPath)) {
          return sendJson(res, 400, {
            ok: false,
            error: 'No se encontró admin/keys/license_private.pem. Ejecuta "node admin/generar_claves.js" primero.'
          });
        }
        const parsed = await readJsonBody(req, 64 * 1024);
        const rawId = String(parsed.machineId || '').trim();
        if (!isValidMachineId(rawId)) {
          return sendJson(res, 400, {
            ok: false,
            error: 'Machine ID inválido. Formato esperado: {{SERIAL_PREFIX}}-XXXX-XXXX-XXXX'
          });
        }

        const dias = parsed.dias !== undefined ? Number(parsed.dias) : 365;
        const privateKeyPem = fs.readFileSync(privateKeyPath, 'utf8');
        const result = emitirLicencia(privateKeyPem, {
          machineId: rawId.startsWith('subi_') ? rawId : rawId.toUpperCase(),
          plan: parsed.plan || 'PRO',
          dias
        });

        const serial = result.payload.machine_id;
        const expIso = result.payload.expira ? new Date(result.payload.expira).toISOString() : 'sin_vencimiento';
        const emitidaIso = new Date(result.payload.emitida).toISOString();
        const refPago = String(parsed.ref_pago || '').trim();
        const actor = String(parsed.actor || 'admin-pc').trim();
        const previousSerial = parsed.previousSerial ? String(parsed.previousSerial).trim().toUpperCase() : '';
        const previousLicenseId = parsed.previousLicenseId ? String(parsed.previousLicenseId).trim() : '';

        let auditEntry;
        if (previousSerial && previousSerial !== serial) {
          auditEntry = audit.registrarAuditoria({
            accion: 'CAMBIO_EQUIPO',
            serial,
            serial_anterior: previousSerial,
            serial_nuevo: serial,
            license_id: result.payload.id,
            plan: result.payload.plan,
            expira: expIso,
            motivo: String(parsed.motivo || 'cambio_equipo'),
            ref_pago: refPago,
            actor
          }, dataDir);
          audit.actualizarEstadoCliente(previousSerial, 'REEMPLAZADA', dataDir);
        } else if (previousLicenseId) {
          auditEntry = audit.registrarAuditoria({
            accion: 'LICENCIA_RENOVADA',
            serial,
            license_id: result.payload.id,
            license_id_anterior: previousLicenseId,
            plan: result.payload.plan,
            expira: expIso,
            ref_pago: refPago,
            actor
          }, dataDir);
        } else {
          auditEntry = audit.registrarAuditoria({
            accion: 'LICENCIA_EMITIDA',
            serial,
            license_id: result.payload.id,
            plan: result.payload.plan,
            expira: expIso,
            ref_pago: refPago,
            actor
          }, dataDir);
        }

        // Inventario privado (único sitio con cliente/contacto)
        audit.upsertCliente({
          serial,
          license_id: result.payload.id,
          cliente: String(parsed.cliente || '').trim(),
          contacto: String(parsed.contacto || '').trim(),
          plan: result.payload.plan,
          estado: 'ACTIVO',
          emitida: emitidaIso.slice(0, 10),
          vence: result.payload.expira ? expIso.slice(0, 10) : 'sin_vencimiento',
          ref_pago: refPago
        }, dataDir);

        return sendJson(res, 200, {
          ok: true,
          machineId: serial,
          token: result.token,
          payload: result.payload,
          audit: auditEntry
        });
      } catch (err) {
        return sendJson(res, 500, {
          ok: false,
          error: 'Error al firmar licencia: ' + err.message
        });
      }
    }

    if (req.method === 'POST' && reqUrl === '/api/audit') {
      try {
        const evt = await readJsonBody(req, 64 * 1024);
        if (!evt || !evt.accion) {
          return sendJson(res, 400, { ok: false, error: 'Falta campo accion' });
        }
        // Proteger bitácora contra datos personales directos
        const sanitized = {
          accion: String(evt.accion).slice(0, 60),
          ...(evt.serial ? { serial: String(evt.serial).trim().toUpperCase() } : {}),
          ...(evt.serial_anterior ? { serial_anterior: String(evt.serial_anterior).trim().toUpperCase() } : {}),
          ...(evt.serial_nuevo ? { serial_nuevo: String(evt.serial_nuevo).trim().toUpperCase() } : {}),
          ...(evt.license_id ? { license_id: String(evt.license_id).trim() } : {}),
          ...(evt.license_id_anterior ? { license_id_anterior: String(evt.license_id_anterior).trim() } : {}),
          ...(evt.plan ? { plan: String(evt.plan).trim() } : {}),
          ...(evt.expira !== undefined ? { expira: evt.expira } : {}),
          ...(evt.valor_anterior !== undefined ? { valor_anterior: evt.valor_anterior } : {}),
          ...(evt.valor_nuevo !== undefined ? { valor_nuevo: evt.valor_nuevo } : {}),
          ...(evt.motivo !== undefined ? { motivo: String(evt.motivo) } : {}),
          ...(evt.ref_pago ? { ref_pago: String(evt.ref_pago) } : {}),
          ...(evt.gist_version ? { gist_version: String(evt.gist_version) } : {}),
          actor: String(evt.actor || 'admin-pc')
        };

        const entry = audit.registrarAuditoria(sanitized, dataDir);

        if (sanitized.serial) {
          if (sanitized.accion === 'LICENCIA_REVOCADA') {
            audit.actualizarEstadoCliente(sanitized.serial, 'REVOCADO', dataDir);
          } else if (sanitized.accion === 'SERIAL_BLOQUEADO') {
            audit.actualizarEstadoCliente(sanitized.serial, 'BLOQUEADO', dataDir);
          } else if (sanitized.accion === 'SERIAL_DESBLOQUEADO') {
            audit.actualizarEstadoCliente(sanitized.serial, 'ACTIVO', dataDir);
          }
        }

        return sendJson(res, 200, { ok: true, entry });
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    if (req.method === 'GET' && reqUrl === '/api/audit') {
      try {
        const limit = Math.min(200, Math.max(1, parseInt(parsedUrl.searchParams.get('limit') || '50', 10) || 50));
        const serialFilter = parsedUrl.searchParams.get('serial') || '';
        const events = audit.leerUltimosEventos(limit, serialFilter, dataDir);
        const sealStatus = audit.obtenerEstadoSello(dataDir);
        return sendJson(res, 200, { ok: true, events, sealStatus });
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    if (req.method === 'GET' && reqUrl === '/api/audit/verify') {
      try {
        const { auditFile } = audit.getPaths(dataDir);
        const result = audit.verificarCadena(auditFile);
        return sendJson(res, 200, { ok: true, result });
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    if (req.method === 'POST' && reqUrl === '/api/audit/seal') {
      try {
        if (!fs.existsSync(privateKeyPath)) {
          return sendJson(res, 400, { ok: false, error: 'Falta license_private.pem para firmar sello semanal.' });
        }
        const privateKeyPem = fs.readFileSync(privateKeyPath, 'utf8');
        const sello = audit.selloSemanal(privateKeyPem, dataDir);
        return sendJson(res, 200, { ok: true, sello, sealStatus: audit.obtenerEstadoSello(dataDir) });
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    if (req.method === 'GET' && reqUrl === '/api/audit/export.csv') {
      try {
        const csv = audit.exportarAuditoriaCsv(dataDir);
        const today = new Date().toISOString().slice(0, 10);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="audit-${today}.csv"`,
          'Cache-Control': 'no-store'
        });
        return res.end('\uFEFF' + csv);
      } catch (err) {
        res.writeHead(500);
        return res.end('Error exportando CSV: ' + err.message);
      }
    }

    if (req.method === 'GET' && reqUrl === '/api/clients') {
      try {
        return sendJson(res, 200, { ok: true, clients: audit.leerClientes(dataDir) });
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    if (req.method === 'GET' && reqUrl === '/api/backup.zip') {
      const os = require('os');
      const { execFileSync } = require('child_process');
      let tmpDir = '';
      try {
        const today = new Date().toISOString().slice(0, 10);
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'twrs_backup_'));
        const stageDir = path.join(tmpDir, 'respaldo_admin');
        fs.mkdirSync(stageDir, { recursive: true });

        const keysSrc = path.join(__dirname, 'keys');
        if (fs.existsSync(keysSrc)) {
          fs.cpSync(keysSrc, path.join(stageDir, 'keys'), { recursive: true });
        }
        if (fs.existsSync(dataDir)) {
          fs.cpSync(dataDir, path.join(stageDir, 'data'), { recursive: true });
        }

        const zipPath = path.join(tmpDir, `respaldo-admin-${today}.zip`);
        if (process.platform === 'win32') {
          execFileSync('powershell', [
            '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command',
            `Compress-Archive -Path '${stageDir.replace(/'/g, "''")}\\*' -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`
          ], { windowsHide: true });
        } else {
          execFileSync('zip', ['-r', zipPath, '.'], { cwd: stageDir });
        }

        const zipBuf = fs.readFileSync(zipPath);
        res.writeHead(200, {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="respaldo-admin-${today}.zip"`,
          'Content-Length': zipBuf.length,
          'Cache-Control': 'no-store'
        });
        return res.end(zipBuf);
      } catch (err) {
        res.writeHead(500);
        return res.end('Error generando respaldo: ' + err.message);
      } finally {
        if (tmpDir) {
          try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
        }
      }
    }

    if (req.method === 'POST' && reqUrl === '/api/conciliar') {
      try {
        const body = await readJsonBody(req, 2 * 1024 * 1024);
        const telRows = body.telemetryCsv
          ? conciliar.parseResumenMaquinasCsv(body.telemetryCsv)
          : (Array.isArray(body.resumenMaquinasRows) ? body.resumenMaquinasRows : []);
        const report = conciliar.ejecutarConciliacion({
          controlLicenses: body.controlLicenses || {},
          resumenMaquinasRows: telRows,
          dataDir,
          reportsDir,
          saveReport: true
        });
        return sendJson(res, 200, { ok: true, report });
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    res.writeHead(404);
    res.end('Not Found');
  });
}

if (require.main === module) {
  const server = createAdminServer();
  server.listen(PORT, '127.0.0.1', () => {
    const addr = server.address();
    const actualPort = addr && typeof addr === 'object' ? addr.port : PORT;
    console.log(`[Admin Server] Panel local activo en http://127.0.0.1:${actualPort}`);
    console.log(`[Admin Server] Firma Ed25519 local: ${fs.existsSync(PRIVATE_KEY_PATH) ? 'HABILITADA' : 'DESHABILITADA (falta license_private.pem)'}`);
  });
}

module.exports = {
  emitirLicencia,
  isValidMachineId,
  createAdminServer
};
