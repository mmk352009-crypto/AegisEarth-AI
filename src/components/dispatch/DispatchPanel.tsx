'use client';

import React, { useState } from 'react';
import {
  AlertOctagon,
  CheckCircle,
  Clock,
  HelpCircle,
  Navigation,
  ShieldAlert,
  Truck,
  Users,
} from 'lucide-react';
import { DispatchRecommendation, UserRole } from '@/types/aegis';

interface DispatchPanelProps {
  dispatches: DispatchRecommendation[];
  userRole: UserRole;
  onDispatchAction: (
    dispatchId: string,
    action: 'approve' | 'acknowledge'
  ) => Promise<void>;
}

export default function DispatchPanel({
  dispatches,
  userRole,
  onDispatchAction,
}: DispatchPanelProps) {
  const [expandedWhy, setExpandedWhy] = useState<string | null>(
    dispatches[0]?.id ?? null
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleAction = async (
    id: string,
    action: 'approve' | 'acknowledge'
  ) => {
    setBusyId(id);
    try {
      await onDispatchAction(id, action);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertOctagon className="h-4 w-4 text-red-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Priority Alerts & Dispatch
          </h2>
        </div>
        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-300">
          {dispatches.length} ACTIVE ZONES
        </span>
      </div>

      <div className="space-y-2.5">
        {dispatches.map((dsp) => {
          const isCritical = dsp.urgencyTier === 'CRITICAL';
          const isModerate = dsp.urgencyTier === 'MODERATE';
          const tierBorder = isCritical
            ? 'border-red-500/40 bg-red-950/15'
            : isModerate
            ? 'border-amber-500/35 bg-amber-950/10'
            : 'border-emerald-500/35 bg-emerald-950/10';
          const tierBadge = isCritical
            ? 'bg-red-500/20 text-red-300 border-red-500/40'
            : isModerate
            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

          const showWhy = expandedWhy === dsp.id;

          return (
            <div
              key={dsp.id}
              className={`rounded-xl border p-3 transition ${tierBorder}`}
            >
              {/* Top Priority Header */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${tierBadge}`}
                    >
                      P{dsp.priorityRank} • {dsp.urgencyTier} ({dsp.urgencyScore})
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {dsp.id}
                    </span>
                  </div>
                  <h3 className="mt-1 text-xs font-bold text-white">
                    {dsp.targetZone}
                  </h3>
                </div>

                {dsp.status === 'approved' ? (
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 border border-emerald-500/40">
                    <CheckCircle className="h-3 w-3" /> APPROVED
                  </span>
                ) : dsp.status === 'acknowledged' ? (
                  <span className="inline-flex items-center gap-1 rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold text-cyan-300 border border-cyan-500/40">
                    ACK
                  </span>
                ) : (
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-amber-300">
                    PENDING
                  </span>
                )}
              </div>

              {/* Resource & Route Telemetry */}
              <div className="mt-2 space-y-1 text-[11px] text-slate-300">
                <div className="flex items-center gap-1.5">
                  <Truck className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                  <span className="font-medium text-cyan-100">
                    {dsp.recommendedUnit}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Navigation className="h-3 w-3 text-emerald-400" />
                    {dsp.routeMode.replace('_', ' ').toUpperCase()} ({dsp.routeDistanceKm} km)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 text-amber-400" />
                    ETA {dsp.etaMinutes} min
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3 text-red-400" />
                    {dsp.affectedPopulation} exposed
                  </span>
                </div>

                <div className="flex flex-wrap gap-1 pt-1">
                  {dsp.equipment.map((eq) => (
                    <span
                      key={eq}
                      className="rounded bg-slate-900/90 px-1.5 py-0.5 text-[10px] text-slate-300 border border-slate-700/80"
                    >
                      {eq}
                    </span>
                  ))}
                </div>
              </div>

              {/* Explainable "Why this priority?" Toggle */}
              <div className="mt-2 pt-2 border-t border-slate-800/70">
                <button
                  type="button"
                  onClick={() => setExpandedWhy(showWhy ? null : dsp.id)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-300 hover:text-cyan-200"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  {showWhy ? 'Hide "Why this priority?"' : 'Why this priority?'}
                </button>
                {showWhy && (
                  <ul className="mt-1.5 space-y-1 rounded bg-slate-950/80 p-2 text-[11px] text-slate-300 border border-slate-800">
                    {dsp.whyThisPriority.map((reason, idx) => (
                      <li key={idx} className="leading-snug">
                        • {reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* RBAC-Protected Dispatch Action Bar */}
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === dsp.id || dsp.status === 'approved'}
                  onClick={() => handleAction(dsp.id, 'approve')}
                  className={`flex-1 inline-flex items-center justify-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    dsp.status === 'approved'
                      ? 'bg-emerald-950/50 text-emerald-400 border border-emerald-500/30 cursor-default'
                      : userRole === 'Commander'
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-slate-950'
                      : 'bg-slate-800/90 hover:bg-red-950/50 text-slate-300 border border-slate-700'
                  }`}
                  title={
                    userRole === 'Commander'
                      ? 'Approve dispatch order'
                      : 'Test RBAC enforcement (Commander role required)'
                  }
                >
                  {userRole !== 'Commander' && dsp.status !== 'approved' && (
                    <ShieldAlert className="h-3 w-3 text-amber-400" />
                  )}
                  {dsp.status === 'approved'
                    ? `Approved (${dsp.approvedBy?.split(' ')[0] ?? 'CMD'})`
                    : 'Approve Dispatch'}
                </button>

                <button
                  type="button"
                  disabled={busyId === dsp.id || dsp.status !== 'pending_approval'}
                  onClick={() => handleAction(dsp.id, 'acknowledge')}
                  className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                >
                  Ack
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
