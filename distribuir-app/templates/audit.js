const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_DATA_DIR = path.join(__dirname, 'data');
const ZEROS = '0'.repeat(64);

function sha256(s) {
  return crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');
}

function getPaths(dataDir = DEFAULT_DATA_DIR) {
  return {
    dataDir,
    auditFile: path.join(dataDir, 'audit.jsonl'),
    clientesFile: path.join(dataDir, 'clientes.csv'),
    sealFile: path.join(dataDir, 'sello_semanal.json')
  };
}

function ultimoHash(auditFile = getPaths().auditFile) {
  if (!fs.existsSync(auditFile)) return ZEROS;
  const lineas = fs.readFileSync(auditFile, 'utf8').split(/\r?\n/).filter(Boolean);
  if (lineas.length === 0) return ZEROS;
  return JSON.parse(lineas[lineas.length - 1]).hash;
}

/**
 * Registra un evento en la bitácora append-only encadenada por SHA-256.
 * No almacenar datos personales (nombre, email, datos de pago) aquí; usar clientes.csv.
 * evento: { accion, serial, license_id, plan, expira, motivo, ref_pago, actor, gist_version, ... }
 */
function registrarAuditoria(evento, dataDir = DEFAULT_DATA_DIR) {
  const { auditFile } = getPaths(dataDir);
  fs.mkdirSync(path.dirname(auditFile), { recursive: true });
  const entrada = {
    ts: new Date().toISOString(),
    ...evento,
    prev: ultimoHash(auditFile)
  };
  entrada.hash = sha256(JSON.stringify(entrada));
  fs.appendFileSync(auditFile, JSON.stringify(entrada) + '\n', 'utf8');
  return entrada;
}

function verificarCadena(auditFile = getPaths().auditFile) {
  if (!fs.existsSync(auditFile)) return { ok: true, total: 0 };
  const lineas = fs.readFileSync(auditFile, 'utf8').split(/\r?\n/).filter(Boolean);
  let prev = ZEROS;
  for (let i = 0; i < lineas.length; i++) {
    try {
      const parsed = JSON.parse(lineas[i]);
      const { hash, ...resto } = parsed;
      if (resto.prev !== prev || sha256(JSON.stringify(resto)) !== hash) {
        return { ok: false, linea: i + 1, total: lineas.length };
      }
      prev = hash;
    } catch (_) {
      return { ok: false, linea: i + 1, total: lineas.length };
    }
  }
  return { ok: true, total: lineas.length };
}

function selloSemanal(privateKeyPem, dataDir = DEFAULT_DATA_DIR) {
  const { auditFile, sealFile } = getPaths(dataDir);
  fs.mkdirSync(path.dirname(sealFile), { recursive: true });
  const hash = ultimoHash(auditFile);
  const firma = crypto.sign(null, Buffer.from(hash, 'utf8'), privateKeyPem).toString('base64url');
  const sello = {
    fecha: new Date().toISOString(),
    ultimo_hash: hash,
    firma
  };
  fs.writeFileSync(sealFile, JSON.stringify(sello, null, 2), 'utf8');
  return sello;
}

function obtenerEstadoSello(dataDir = DEFAULT_DATA_DIR) {
  const { sealFile, auditFile } = getPaths(dataDir);
  const hasAudit = fs.existsSync(auditFile) && fs.readFileSync(auditFile, 'utf8').trim().length > 0;
  if (!fs.existsSync(sealFile)) {
    return {
      existe: false,
      requiereSello: hasAudit,
      diasTranscurridos: null,
      ultimoSello: null
    };
  }
  try {
    const ultimoSello = JSON.parse(fs.readFileSync(sealFile, 'utf8'));
    const fechaMs = Date.parse(ultimoSello.fecha || '');
    const dias = Number.isNaN(fechaMs) ? null : Math.floor((Date.now() - fechaMs) / (24 * 3600 * 1000));
    return {
      existe: true,
      requiereSello: dias === null || dias > 7,
      diasTranscurridos: dias,
      ultimoSello
    };
  } catch (_) {
    return { existe: false, requiereSello: true, diasTranscurridos: null, ultimoSello: null };
  }
}

function leerUltimosEventos(limit = 50, serialFilter = '', dataDir = DEFAULT_DATA_DIR) {
  const { auditFile } = getPaths(dataDir);
  if (!fs.existsSync(auditFile)) return [];
  const lineas = fs.readFileSync(auditFile, 'utf8').split(/\r?\n/).filter(Boolean);
  const filterClean = String(serialFilter || '').trim().toUpperCase();
  const parsed = [];
  for (let i = lineas.length - 1; i >= 0; i--) {
    try {
      const obj = JSON.parse(lineas[i]);
      if (filterClean) {
        const matchFields = [obj.serial, obj.serial_anterior, obj.serial_nuevo, obj.license_id]
          .filter(Boolean)
          .map(v => String(v).toUpperCase());
        if (!matchFields.some(v => v.includes(filterClean))) continue;
      }
      parsed.push(obj);
      if (parsed.length >= limit) break;
    } catch (_) {}
  }
  return parsed;
}

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function exportarAuditoriaCsv(dataDir = DEFAULT_DATA_DIR) {
  const { auditFile } = getPaths(dataDir);
  const headers = ['ts', 'accion', 'serial', 'license_id', 'plan', 'expira', 'motivo', 'ref_pago', 'actor', 'gist_version', 'prev', 'hash'];
  const lines = [headers.join(',')];
  if (fs.existsSync(auditFile)) {
    const rawLines = fs.readFileSync(auditFile, 'utf8').split(/\r?\n/).filter(Boolean);
    for (const raw of rawLines) {
      try {
        const obj = JSON.parse(raw);
        lines.push(headers.map(h => csvEscape(obj[h] ?? '')).join(','));
      } catch (_) {}
    }
  }
  return lines.join('\r\n');
}

const CLIENTES_HEADERS = ['serial', 'license_id', 'cliente', 'contacto', 'plan', 'estado', 'emitida', 'vence', 'ref_pago'];

function leerClientes(dataDir = DEFAULT_DATA_DIR) {
  const { clientesFile } = getPaths(dataDir);
  if (!fs.existsSync(clientesFile)) return [];
  const rawLines = fs.readFileSync(clientesFile, 'utf8').split(/\r?\n/).filter(Boolean);
  if (rawLines.length <= 1) return [];
  const headers = parseCsvLine(rawLines[0]);
  const rows = [];
  for (let i = 1; i < rawLines.length; i++) {
    const cols = parseCsvLine(rawLines[i]);
    const row = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = cols[j] || '';
    }
    rows.push(row);
  }
  return rows;
}

function guardarClientes(rows, dataDir = DEFAULT_DATA_DIR) {
  const { clientesFile } = getPaths(dataDir);
  fs.mkdirSync(path.dirname(clientesFile), { recursive: true });
  const csvLines = [CLIENTES_HEADERS.join(',')];
  for (const r of rows) {
    csvLines.push(CLIENTES_HEADERS.map(h => csvEscape(r[h] ?? '')).join(','));
  }
  fs.writeFileSync(clientesFile, csvLines.join('\r\n') + '\r\n', 'utf8');
}

function upsertCliente(entry, dataDir = DEFAULT_DATA_DIR) {
  const rows = leerClientes(dataDir);
  const serialUpper = String(entry.serial || '').trim().toUpperCase();
  const idx = rows.findIndex(r => String(r.serial || '').trim().toUpperCase() === serialUpper);
  const prev = idx >= 0 ? rows[idx] : {};
  const merged = {
    serial: serialUpper,
    license_id: entry.license_id !== undefined ? entry.license_id : (prev.license_id || ''),
    cliente: entry.cliente !== undefined && entry.cliente !== '' ? entry.cliente : (prev.cliente || ''),
    contacto: entry.contacto !== undefined && entry.contacto !== '' ? entry.contacto : (prev.contacto || ''),
    plan: entry.plan !== undefined ? entry.plan : (prev.plan || 'PRO'),
    estado: entry.estado !== undefined ? entry.estado : (prev.estado || 'ACTIVO'),
    emitida: entry.emitida !== undefined ? entry.emitida : (prev.emitida || ''),
    vence: entry.vence !== undefined ? entry.vence : (prev.vence || ''),
    ref_pago: entry.ref_pago !== undefined && entry.ref_pago !== '' ? entry.ref_pago : (prev.ref_pago || '')
  };
  if (idx >= 0) {
    rows[idx] = merged;
  } else {
    rows.push(merged);
  }
  guardarClientes(rows, dataDir);
  return merged;
}

function actualizarEstadoCliente(serial, estado, dataDir = DEFAULT_DATA_DIR) {
  const rows = leerClientes(dataDir);
  const serialUpper = String(serial || '').trim().toUpperCase();
  const idx = rows.findIndex(r => String(r.serial || '').trim().toUpperCase() === serialUpper);
  if (idx >= 0) {
    rows[idx].estado = estado;
    guardarClientes(rows, dataDir);
    return rows[idx];
  }
  return null;
}

module.exports = {
  getPaths,
  ultimoHash,
  registrarAuditoria,
  verificarCadena,
  selloSemanal,
  obtenerEstadoSello,
  leerUltimosEventos,
  exportarAuditoriaCsv,
  leerClientes,
  upsertCliente,
  actualizarEstadoCliente,
  parseCsvLine
};
