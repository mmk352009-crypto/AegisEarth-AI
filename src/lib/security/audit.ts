import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AuditAction, AuditEvent, UserRole } from '@/types/aegis';

const GENESIS_HASH =
  '0000000000000000000000000000000000000000000000000000000000000000';

const globalForAudit = globalThis as unknown as {
  __aegisAuditChain?: AuditEvent[];
};

const AUDIT_DIR = path.join(process.cwd(), '.aegis-data');
const AUDIT_FILE = path.join(AUDIT_DIR, 'audit-chain.jsonl');

export function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

function loadInitialChain(): AuditEvent[] {
  if (globalForAudit.__aegisAuditChain) {
    return globalForAudit.__aegisAuditChain;
  }
  try {
    if (fs.existsSync(AUDIT_FILE)) {
      const lines = fs
        .readFileSync(AUDIT_FILE, 'utf8')
        .split('\n')
        .filter((l) => l.trim().length > 0);
      const parsed = lines.map((line) => JSON.parse(line) as AuditEvent);
      globalForAudit.__aegisAuditChain = parsed;
      return parsed;
    }
  } catch {
    // Fallback cleanly to in-memory ledger if filesystem is read-only
  }
  globalForAudit.__aegisAuditChain = [];
  return globalForAudit.__aegisAuditChain;
}

function persistAuditEvent(event: AuditEvent): void {
  try {
    if (!fs.existsSync(AUDIT_DIR)) {
      fs.mkdirSync(AUDIT_DIR, { recursive: true });
    }
    fs.appendFileSync(AUDIT_FILE, `${JSON.stringify(event)}\n`, {
      encoding: 'utf8',
    });
  } catch {
    // Non-fatal fallback if directory is restricted
  }
}

export function appendAuditEvent(params: {
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'Anonymous';
  action: AuditAction;
  resource: string;
  status: 'ALLOWED' | 'DENIED' | 'BLOCKED';
  details: string;
  payloadForDigest?: string | Uint8Array;
}): AuditEvent {
  const chain = loadInitialChain();
  const prevHash = chain.length > 0 ? chain[chain.length - 1].entryHash : GENESIS_HASH;
  const seq = chain.length + 1;
  const id = `AUD-${String(seq).padStart(5, '0')}-${randomUUID().slice(0, 6).toUpperCase()}`;
  const timestamp = new Date().toISOString();
  const payloadSha256 = params.payloadForDigest
    ? sha256Hex(params.payloadForDigest)
    : sha256Hex(`${params.action}:${params.resource}:${timestamp}`);

  const canonical = JSON.stringify({
    id,
    seq,
    timestamp,
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: params.action,
    resource: params.resource,
    status: params.status,
    details: params.details,
    payloadSha256,
    prevHash,
  });

  const entryHash = sha256Hex(canonical);
  const event: AuditEvent = {
    id,
    seq,
    timestamp,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: params.action,
    resource: params.resource,
    status: params.status,
    details: params.details,
    payloadSha256,
    prevHash,
    entryHash,
  };

  chain.push(event);
  if (chain.length > 10000) {
    chain.shift();
  }
  persistAuditEvent(event);
  return event;
}

export function getAuditLog(limit = 100): AuditEvent[] {
  const chain = loadInitialChain();
  return [...chain].slice(-limit).reverse();
}

export function verifyAuditChain(): {
  intact: boolean;
  totalEntries: number;
  headHash: string;
  brokenAtSeq?: number;
} {
  const chain = loadInitialChain();
  if (chain.length === 0) {
    return { intact: true, totalEntries: 0, headHash: GENESIS_HASH };
  }

  for (let i = 0; i < chain.length; i++) {
    const entry = chain[i];
    const expectedPrev =
      i === 0
        ? entry.seq === 1
          ? GENESIS_HASH
          : entry.prevHash
        : chain[i - 1].entryHash;
    if (entry.prevHash !== expectedPrev) {
      return {
        intact: false,
        totalEntries: chain.length,
        headHash: chain[chain.length - 1].entryHash,
        brokenAtSeq: entry.seq,
      };
    }
    const canonical = JSON.stringify({
      id: entry.id,
      seq: entry.seq,
      timestamp: entry.timestamp,
      actorId: entry.actorId,
      actorRole: entry.actorRole,
      action: entry.action,
      resource: entry.resource,
      status: entry.status,
      details: entry.details,
      payloadSha256: entry.payloadSha256,
      prevHash: entry.prevHash,
    });
    if (sha256Hex(canonical) !== entry.entryHash) {
      return {
        intact: false,
        totalEntries: chain.length,
        headHash: chain[chain.length - 1].entryHash,
        brokenAtSeq: entry.seq,
      };
    }
  }

  return {
    intact: true,
    totalEntries: chain.length,
    headHash: chain[chain.length - 1].entryHash,
  };
}
