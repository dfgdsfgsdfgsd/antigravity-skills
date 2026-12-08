const fs = require('fs');
const path = require('path');
const audit = require('./audit');

const DEFAULT_REPORTS_DIR = path.join(__dirname, 'reports');

function decodePayload(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 2) return null;
    return JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  } catch (_) {
    return null;
  }
}

function parseResumenMaquinasCsv(csvText) {
  if (!csvText || !String(csvText).trim()) return [];
  const lines = String(csvText).split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length <= 1) return [];
  const headers = audit.parseCsvLine(lines[0]).map(h => h.trim().toLowerCase());
  const idxId = headers.findIndex(h => h.includes('machine id') || h === 'machine_id');
  const idxPlan = headers.findIndex(h => h === 'plan');
  const idxLast = headers.findIndex(h => h.includes('última') || h.includes('ultima') || h.includes('last'));
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = audit.parseCsvLine(lines[i]);
    const machineId = idxId >= 0 ? String(cols[idxId] || '').trim() : '';
    if (!machineId) continue;
    rows.push({
      machine_id: machineId,
      plan: idxPlan >= 0 ? String(cols[idxPlan] || '').trim().toUpperCase() : '',
      last_seen: idxLast >= 0 ? String(cols[idxLast] || '').trim() : ''
    });
  }
  return rows;
}

function formatDateIso(ms) {
  if (!ms || !Number.isFinite(ms)) return 'sin_vencimiento';
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Cruza las 3 fuentes:
 * 1) licenses de control.json ({ serial: token })
 * 2) inventario privado admin/data/clientes.csv
 * 3) filas de Resumen Máquinas (telemetría exportada)
 */
function ejecutarConciliacion({
  controlLicenses = {},
  clientes = null,
  resumenMaquinasRows = [],
  dataDir = audit.getPaths().dataDir,
  reportsDir = DEFAULT_REPORTS_DIR,
  nowMs = Date.now(),
  saveReport = true
} = {}) {
  const invList = Array.isArray(clientes) ? clientes : audit.leerClientes(dataDir);
  const clientBySerial = new Map();
  for (const c of invList) {
    if (c && c.serial) clientBySerial.set(String(c.serial).trim().toUpperCase(), c);
  }

  const publishedBySerial = new Map();
  for (const [serialRaw, token] of Object.entries(controlLicenses || {})) {
    const serial = String(serialRaw || '').trim().toUpperCase();
    const payload = decodePayload(token);
    publishedBySerial.set(serial, { serial, token, payload });
  }

  const sinClienteOPago = [];
  const clientesPagadosSinLicencia = [];
  const vencidasPublicadas = [];
  const vencenEn7Dias = [];
  const vencenEn30Dias = [];
  const proTelemetriaSinLicencia = [];

  const ms7 = 7 * 24 * 3600 * 1000;
  const ms30 = 30 * 24 * 3600 * 1000;

  // 1, 3 y 4: revisar todas las licencias publicadas en control.json
  for (const [serial, entry] of publishedBySerial.entries()) {
    const inv = clientBySerial.get(serial);
    if (!inv || (!inv.cliente && !inv.ref_pago) || !inv.ref_pago) {
      sinClienteOPago.push({
        serial,
        license_id: (entry.payload && entry.payload.id) || (inv && inv.license_id) || '-',
        cliente: (inv && inv.cliente) || '(sin inventario)',
        ref_pago: (inv && inv.ref_pago) || '(sin ref_pago)'
      });
    }

    const expMs = entry.payload && typeof entry.payload.expira === 'number' && entry.payload.expira > 0
      ? entry.payload.expira
      : null;

    if (expMs !== null) {
      const rem = expMs - nowMs;
      if (rem < 0) {
        vencidasPublicadas.push({
          serial,
          license_id: (entry.payload && entry.payload.id) || '-',
          vence: formatDateIso(expMs)
        });
      } else if (rem <= ms7) {
        vencenEn7Dias.push({
          serial,
          license_id: (entry.payload && entry.payload.id) || '-',
          vence: formatDateIso(expMs),
          dias_restantes: Math.ceil(rem / (24 * 3600 * 1000))
        });
      } else if (rem <= ms30) {
        vencenEn30Dias.push({
          serial,
          license_id: (entry.payload && entry.payload.id) || '-',
          vence: formatDateIso(expMs),
          dias_restantes: Math.ceil(rem / (24 * 3600 * 1000))
        });
      }
    }
  }

  // 2: clientes pagados sin licencia publicada vigente en control.json
  for (const inv of invList) {
    const serial = String(inv.serial || '').trim().toUpperCase();
    const tienePago = Boolean(String(inv.ref_pago || '').trim());
    const estadoActivo = String(inv.estado || '').trim().toUpperCase() !== 'REVOCADO';
    if (tienePago && estadoActivo) {
      const pub = publishedBySerial.get(serial);
      const expMs = pub && pub.payload && typeof pub.payload.expira === 'number' && pub.payload.expira > 0
        ? pub.payload.expira
        : null;
      const vigente = Boolean(pub && (expMs === null || expMs >= nowMs));
      if (!vigente) {
        clientesPagadosSinLicencia.push({
          serial,
          cliente: inv.cliente || '-',
          ref_pago: inv.ref_pago,
          motivo: pub ? 'licencia_vencida' : 'no_publicada_en_control'
        });
      }
    }
  }

  // 5: máquinas activas en telemetría con plan PRO sin licencia vigente
  for (const row of (resumenMaquinasRows || [])) {
    const serial = String(row.machine_id || '').trim().toUpperCase();
    if (!serial) continue;
    if (String(row.plan || '').toUpperCase() === 'PRO') {
      const pub = publishedBySerial.get(serial);
      const expMs = pub && pub.payload && typeof pub.payload.expira === 'number' && pub.payload.expira > 0
        ? pub.payload.expira
        : null;
      const vigente = Boolean(pub && (expMs === null || expMs >= nowMs));
      if (!vigente) {
        proTelemetriaSinLicencia.push({
          machine_id: serial,
          last_seen: row.last_seen || '-',
          motivo: pub ? 'licencia_vencida' : 'sin_licencia_en_control'
        });
      }
    }
  }

  const totalAlertas =
    sinClienteOPago.length +
    clientesPagadosSinLicencia.length +
    vencidasPublicadas.length +
    vencenEn7Dias.length +
    vencenEn30Dias.length +
    proTelemetriaSinLicencia.length;

  const fechaHoy = new Date(nowMs).toISOString().slice(0, 10);
  const md = [
    `# Reporte de Conciliación de Licencias — ${fechaHoy}`,
    ``,
    `- **Licencias publicadas en control.json:** ${publishedBySerial.size}`,
    `- **Registros en inventario privado (clientes.csv):** ${invList.length}`,
    `- **Máquinas en telemetría analizadas:** ${(resumenMaquinasRows || []).length}`,
    `- **Total alertas detectadas:** ${totalAlertas}`,
    ``,
    `## 1. Licencias publicadas sin cliente o sin \`ref_pago\` (${sinClienteOPago.length})`,
    ...(sinClienteOPago.length
      ? sinClienteOPago.map(x => `- \`${x.serial}\` (id: \`${x.license_id}\`) — cliente: ${x.cliente}, ref_pago: ${x.ref_pago}`)
      : ['- Ninguna.']),
    ``,
    `## 2. Clientes pagados sin licencia publicada vigente (${clientesPagadosSinLicencia.length})`,
    ...(clientesPagadosSinLicencia.length
      ? clientesPagadosSinLicencia.map(x => `- \`${x.serial}\` — cliente: ${x.cliente}, ref_pago: ${x.ref_pago} (${x.motivo})`)
      : ['- Ninguno.']),
    ``,
    `## 3. Licencias vencidas que siguen publicadas (${vencidasPublicadas.length})`,
    ...(vencidasPublicadas.length
      ? vencidasPublicadas.map(x => `- \`${x.serial}\` (id: \`${x.license_id}\`) — venció: ${x.vence}`)
      : ['- Ninguna.']),
    ``,
    `## 4. Próximos vencimientos`,
    `### Vencen en <= 7 días (${vencenEn7Dias.length})`,
    ...(vencenEn7Dias.length
      ? vencenEn7Dias.map(x => `- \`${x.serial}\` — vence ${x.vence} (${x.dias_restantes} días)`)
      : ['- Ninguna.']),
    `### Vencen en 8 a 30 días (${vencenEn30Dias.length})`,
    ...(vencenEn30Dias.length
      ? vencenEn30Dias.map(x => `- \`${x.serial}\` — vence ${x.vence} (${x.dias_restantes} días)`)
      : ['- Ninguna.']),
    ``,
    `## 5. Máquinas en telemetría con plan PRO sin licencia vigente (${proTelemetriaSinLicencia.length})`,
    ...(proTelemetriaSinLicencia.length
      ? proTelemetriaSinLicencia.map(x => `- \`${x.machine_id}\` — última conexión: ${x.last_seen} (${x.motivo})`)
      : ['- Ninguna.'])
  ].join('\n');

  let reportPath = null;
  if (saveReport) {
    fs.mkdirSync(reportsDir, { recursive: true });
    reportPath = path.join(reportsDir, `conciliacion-${fechaHoy}.md`);
    fs.writeFileSync(reportPath, md + '\n', 'utf8');
  }

  return {
    fecha: fechaHoy,
    totalAlertas,
    reportPath,
    markdown: md,
    hallazgos: {
      sinClienteOPago,
      clientesPagadosSinLicencia,
      vencidasPublicadas,
      vencenEn7Dias,
      vencenEn30Dias,
      proTelemetriaSinLicencia
    }
  };
}

if (require.main === module) {
  const controlPath = process.argv[2] || path.join(__dirname, '..', 'subiclip_control_template.json');
  const telemetryCsvPath = process.argv[3] || '';
  let controlData = { licenses: {} };
  if (fs.existsSync(controlPath)) {
    try { controlData = JSON.parse(fs.readFileSync(controlPath, 'utf8')); } catch (_) {}
  }
  const telRows = telemetryCsvPath && fs.existsSync(telemetryCsvPath)
    ? parseResumenMaquinasCsv(fs.readFileSync(telemetryCsvPath, 'utf8'))
    : [];
  const res = ejecutarConciliacion({
    controlLicenses: controlData.licenses || {},
    resumenMaquinasRows: telRows
  });
  console.log('Reporte guardado en:', res.reportPath);
  console.log('Total alertas:', res.totalAlertas);
}

module.exports = {
  ejecutarConciliacion,
  parseResumenMaquinasCsv,
  decodePayload
};
