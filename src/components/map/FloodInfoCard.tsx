'use client';

import React from 'react';
import {
  ChevronRight,
  Cross,
  Home,
  MapPin,
  Navigation,
  Waves,
  X,
} from 'lucide-react';
import { FloodReportSummary } from '@/types/aegis';

interface FloodInfoCardProps {
  report: FloodReportSummary;
  showSafeRoutes: boolean;
  onToggleSafeRoutes: () => void;
  onViewFullAnalysis: () => void;
  onFocusLocation?: () => void;
  onClose?: () => void;
}

const SEVERITY_BADGE = {
  low: { dotColor: 'bg-emerald-500', label: 'Low', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  moderate: { dotColor: 'bg-amber-500', label: 'Moderate', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  severe: { dotColor: 'bg-orange-500', label: 'Severe', cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  critical: { dotColor: 'bg-red-600', label: 'Critical', cls: 'bg-red-50 text-red-800 border-red-200' },
};

export default function FloodInfoCard({
  report,
  showSafeRoutes,
  onToggleSafeRoutes,
  onViewFullAnalysis,
  onFocusLocation,
  onClose,
}: FloodInfoCardProps) {
  const sev = SEVERITY_BADGE[report.severity] ?? SEVERITY_BADGE.severe;

  return (
    <div className="w-full sm:w-88 rounded-2xl bg-white/97 text-slate-900 shadow-2xl border border-slate-200 overflow-hidden backdrop-blur-md">
      <div className="flex items-start justify-between border-b border-slate-100 px-4 py-3 bg-slate-50">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-blue-600">
            <Waves className="h-3.5 w-3.5" />
            <span>Flood Report</span>
          </div>
          <button
            type="button"
            onClick={onFocusLocation}
            title="Zoom map to this flood report"
            className="text-left text-base font-extrabold text-slate-900 mt-0.5 hover:text-blue-700 transition cursor-pointer"
          >
            {report.title}
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-bold ${sev.cls}`}
            >
              <span className={`h-2 w-2 rounded-full ${sev.dotColor}`} />
              {sev.label}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-slate-600 truncate max-w-[195px]">
              <MapPin className="h-3 w-3 text-red-500 shrink-0" />
              <span className="truncate">{report.locationName}</span>
            </span>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title="Minimize card"
            aria-label="Minimize card"
            className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
            <div className="text-[11px] text-slate-500">Affected Area</div>
            <div className="text-sm font-bold text-slate-900">
              {report.affectedAreaKm2} km²
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
            <div className="text-[11px] text-slate-500">People at Risk</div>
            <div className="text-sm font-bold text-red-600">
              {report.peopleAtRisk.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
            <div className="text-[11px] text-slate-500">Blocked Roads</div>
            <div className="text-sm font-bold text-slate-900">
              {report.blockedRoadsCount}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
            <div className="text-[11px] text-slate-500">Damaged Buildings</div>
            <div className="text-sm font-bold text-slate-900">
              {report.damagedBuildingsCount}
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-2.5">
            <div className="flex items-center gap-1 text-[11px] text-emerald-700">
              <Cross className="h-3 w-3 text-red-600" />
              <span>Nearby Hospital</span>
            </div>
            <div className="text-sm font-bold text-emerald-900">
              {report.nearestHospitalKm} km
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-2.5">
            <div className="flex items-center gap-1 text-[11px] text-emerald-700">
              <Home className="h-3 w-3 text-emerald-700" />
              <span>Nearest Shelter</span>
            </div>
            <div className="text-sm font-bold text-emerald-900">
              {report.nearestShelterKm} km
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <div className="text-[11px] font-bold text-amber-900 mb-0.5">
            Recommended Action
          </div>
          <p className="text-xs text-amber-900 leading-snug">
            {report.recommendedAction}
          </p>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onToggleSafeRoutes}
            title="Show or hide safe evacuation routes"
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
              showSafeRoutes
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Navigation className="h-3.5 w-3.5" />
            {showSafeRoutes ? 'Safe Routes On' : 'Show Safe Route'}
          </button>

          <button
            type="button"
            onClick={onViewFullAnalysis}
            title="Open full AI agent, satellite & accuracy analysis"
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <span>View Full Analysis</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
