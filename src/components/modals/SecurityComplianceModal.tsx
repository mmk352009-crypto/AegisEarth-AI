'use client';

import React from 'react';
import {
  CheckCircle2,
  FileCheck,
  Lock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AuditEvent, MissionStateSnapshot, UserRole } from '@/types/aegis';

interface SecurityComplianceModalProps {
  isOpen: boolean;
  onClose: () => void;
  mission: MissionStateSnapshot;
  userRole: UserRole;
  auditLog: AuditEvent[];
  auditIntegrity: {
    intact: boolean;
    totalEntries: number;
    headHash: string;
  };
}

export default function SecurityComplianceModal({
  isOpen,
  onClose,
  mission,
  userRole,
  auditLog,
  auditIntegrity,
}: SecurityComplianceModalProps) {
  if (!isOpen) return null;

  const controls = [
    {
      title: 'Authentication & RBAC',
      status: 'ACTIVE (HS256 JWT)',
      detail: `Signed HttpOnly + SameSite=Strict cookie JWT + CSRF double-submit token. Current Role: ${userRole}. Enforces 403 on unauthorized dispatches/exports.`,
    },
    {
      title: 'Input & File Validation',
      status: 'ENFORCED',
      detail:
        'Magic-byte inspection (MP4/WebM/PNG/JPG/TIFF), path-traversal rejection, strict Zod schemas, prototype-pollution guards, & OWASP CSV formula neutralization (=,+,-,@).',
    },
    {
      title: 'API & Transport Hardening',
      status: 'OWASP HARDENED',
      detail:
        'CSP (object-src none, frame-ancestors none), X-Frame-Options: DENY, nosniff, HSTS preload, strict Origin allowlist, & sliding-window rate limiter.',
    },
    {
      title: 'Agentic AI Guardrails',
      status: 'VERIFIED',
      detail: `Sanitized ${mission.guardrailStats.sanitizedInputs} fields, blocked ${mission.guardrailStats.blockedInjections} injection(s), passed ${mission.guardrailStats.schemaValidationsPassed} Zod output checks, clamped ${mission.guardrailStats.boundsClamped} out-of-range coords.`,
    },
  ];

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-4xl rounded-2xl border border-emerald-500/30 bg-[#0b1221] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#080f1d] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold text-white">
                Enterprise Security, RBAC & Hash-Chained Audit Ledger
              </h2>
              <p className="text-[11px] text-slate-400">
                Defense-in-Depth Compliance Status & Tamper-Evident SHA-256 Telemetry Integrity
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Integrity Banner */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3 flex items-start gap-3">
              <FileCheck className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-emerald-300">
                  Ingested Telemetry SHA-256 Digest
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-200 break-all">
                  {mission.telemetrySha256}
                </div>
              </div>
            </div>

            <div
              className={`rounded-xl border p-3 flex items-start gap-3 ${
                auditIntegrity.intact
                  ? 'border-cyan-500/35 bg-cyan-950/20'
                  : 'border-red-500/40 bg-red-950/30'
              }`}
            >
              <Lock className="h-5 w-5 text-cyan-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
                  <span>Immutable Audit Chain Status:</span>
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                    {auditIntegrity.intact ? 'CRYPTOGRAPHICALLY INTACT' : 'TAMPER DETECTED'}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[10px] text-slate-400 truncate">
                  Entries: {auditIntegrity.totalEntries} • Head: {auditIntegrity.headHash}
                </div>
              </div>
            </div>
          </div>

          {/* 4 Defense-in-Depth Control Pillars */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {controls.map((c) => (
              <div
                key={c.title}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                    <Shield className="h-3.5 w-3.5 text-cyan-400" />
                    {c.title}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 border border-emerald-500/30">
                    <CheckCircle2 className="h-3 w-3" /> {c.status}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
                  {c.detail}
                </p>
              </div>
            ))}
          </div>

          {/* Immutable Audit Log Table */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 overflow-hidden">
            <div className="border-b border-slate-800 bg-slate-900/80 px-4 py-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Live Audit Trail ({auditLog.length} recent events)
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                Role permissions enforced at API boundary
              </span>
            </div>

            {auditLog.length === 0 ? (
              <div className="p-4 text-xs text-amber-300 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4" />
                Audit log visibility is restricted for Viewer role (RBAC protected). Switch to
                Analyst, Field_Responder, or Commander to inspect records.
              </div>
            ) : (
              <div className="max-h-64 overflow-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-slate-900 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="px-3 py-2">Seq</th>
                      <th className="px-3 py-2">Role</th>
                      <th className="px-3 py-2">Action</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Details</th>
                      <th className="px-3 py-2">SHA-256 Chain</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {auditLog.map((ev) => (
                      <tr key={ev.id} className="hover:bg-slate-900/50">
                        <td className="px-3 py-2 font-mono text-slate-400">#{ev.seq}</td>
                        <td className="px-3 py-2 font-medium text-cyan-300">{ev.actorRole}</td>
                        <td className="px-3 py-2 font-mono text-slate-200">{ev.action}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              ev.status === 'ALLOWED'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : ev.status === 'DENIED'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-red-500/20 text-red-300'
                            }`}
                          >
                            {ev.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-300 max-w-xs">{ev.details}</td>
                        <td className="px-3 py-2 font-mono text-[10px] text-slate-500">
                          {ev.entryHash.slice(0, 12)}...
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
