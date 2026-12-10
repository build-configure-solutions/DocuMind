/**
 * siemForwarder.js — connettore SIEM (NIS2, monitoraggio art. 21).
 *
 * Spedisce gli eventi di sicurezza (audit) a un SIEM esterno (Microsoft Sentinel, Elastic,
 * Wazuh, ...) in formato ECS-like. Trasporti supportati senza dipendenze aggiuntive:
 *   - http   : POST JSON a un collector/HEC (SIEM_HTTP_URL [+ SIEM_HTTP_AUTH_HEADER])
 *   - syslog : RFC5424 su UDP/TCP (SIEM_SYSLOG_HOST/PORT/PROTOCOL)
 *
 * Gated da SIEM_ENABLED (default OFF). Fire-and-forget e tollerante agli errori: un SIEM
 * irraggiungibile non deve MAI bloccare o far fallire l'operazione applicativa.
 */
import net from 'net';
import dgram from 'dgram';
import os from 'os';
import { getLogger } from '../config/logger.js';

const log = getLogger('siem');

export function isSiemEnabled() {
  return String(process.env.SIEM_ENABLED || '').toLowerCase() === 'true';
}

/** Mappa una voce di audit in un evento ECS-like (serializzabile in JSON). */
export function toEcsEvent(entry) {
  const ts = entry.timestamp instanceof Date ? entry.timestamp.toISOString() : new Date(entry.timestamp || Date.now()).toISOString();
  const actor = entry.actorId ?? 'system';
  return {
    '@timestamp': ts,
    'event.kind': 'event',
    'event.category': ['audit'],
    'event.action': entry.action,
    'event.outcome': 'success',
    'user.id': entry.actorId ?? null,
    'user.roles': entry.actorRole ? [entry.actorRole] : [],
    'source.ip': entry.ipAddress ?? null,
    'user_agent.original': entry.userAgent ?? null,
    'organization.name': entry.tenantSlug ?? null,
    'documind.resourceType': entry.resourceType ?? null,
    'documind.resourceId': entry.resourceId ?? null,
    'documind.seq': entry.seq != null ? Number(entry.seq) : null,
    'documind.hash': entry.hash ?? null,
    'message': `${entry.action} ${entry.resourceType ?? ''}:${entry.resourceId ?? ''} by ${actor}`.trim(),
  };
}

function sendHttp(event) {
  const url = process.env.SIEM_HTTP_URL;
  if (!url) throw new Error('SIEM_HTTP_URL non impostato');
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.SIEM_HTTP_AUTH_HEADER) {
    const idx = process.env.SIEM_HTTP_AUTH_HEADER.indexOf(':');
    if (idx > 0) headers[process.env.SIEM_HTTP_AUTH_HEADER.slice(0, idx).trim()] = process.env.SIEM_HTTP_AUTH_HEADER.slice(idx + 1).trim();
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Number(process.env.SIEM_TIMEOUT_MS) || 4000);
  return fetch(url, { method: 'POST', headers, body: JSON.stringify(event), signal: ctrl.signal })
    .finally(() => clearTimeout(timer));
}

/** RFC5424: <PRI>1 TIMESTAMP HOST APP PROCID MSGID SD MSG. facility=13(audit), sev=6(info). */
export function toSyslog(event) {
  const pri = 13 * 8 + 6;
  const host = os.hostname();
  return `<${pri}>1 ${event['@timestamp']} ${host} documind ${process.pid} AUDIT - ${JSON.stringify(event)}`;
}

function sendSyslog(event) {
  const host = process.env.SIEM_SYSLOG_HOST;
  const port = Number(process.env.SIEM_SYSLOG_PORT) || 514;
  const proto = (process.env.SIEM_SYSLOG_PROTOCOL || 'udp').toLowerCase();
  if (!host) throw new Error('SIEM_SYSLOG_HOST non impostato');
  const msg = Buffer.from(toSyslog(event), 'utf8');

  return new Promise((resolve, reject) => {
    if (proto === 'tcp') {
      const sock = net.createConnection({ host, port }, () => sock.end(msg));
      sock.setTimeout(Number(process.env.SIEM_TIMEOUT_MS) || 4000, () => sock.destroy(new Error('SIEM syslog TCP timeout')));
      sock.on('error', reject);
      sock.on('close', () => resolve());
    } else {
      const sock = dgram.createSocket('udp4');
      sock.send(msg, port, host, (err) => { sock.close(); err ? reject(err) : resolve(); });
    }
  });
}

/**
 * Inoltra una voce di audit al SIEM (fire-and-forget). Non lancia mai: gli errori sono solo
 * loggati a debug così l'audit/operazione non viene impattata.
 */
export async function forwardAudit(entry) {
  if (!isSiemEnabled()) return;
  try {
    const event = toEcsEvent(entry);
    const transport = (process.env.SIEM_TRANSPORT || 'http').toLowerCase();
    if (transport === 'syslog') await sendSyslog(event);
    else await sendHttp(event);
  } catch (err) {
    log.debug({ err: err.message, action: entry?.action }, 'SIEM forward fallito (ignorato)');
  }
}
