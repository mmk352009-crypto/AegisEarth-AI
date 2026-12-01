'use client';

import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Compass, Crosshair, AlertTriangle } from 'lucide-react';
import { projectPixelToGround } from '@/lib/georef/engine';
import { AccuracyMetrics, GeoreferencedDetection, UavTelemetryFrame } from '@/types/aegis';

interface AccuracyDashboardProps {
  accuracy: AccuracyMetrics;
  frames: UavTelemetryFrame[];
  detections: GeoreferencedDetection[];
}

export default function AccuracyDashboard({
  accuracy,
  frames,
  detections,
}: AccuracyDashboardProps) {
  const [testAltM, setTestAltM] = useState<number>(120);
  const [testPitchDeg, setTestPitchDeg] = useState<number>(-84);
  const [testFocalMm, setTestFocalMm] = useState<number>(24);

  const liveProbe = useMemo(() => {
    const baseFrame = frames[0] ?? {
      frameId: 1,
      timestampSec: 0,
      isoTimestamp: '2026-12-01T03:18:00Z',
      gnss: { lat: 19.8115, lon: 85.8315, altAglM: 120, hdop: 0.7 },
      attitude: { rollDeg: 0.5, pitchDeg: -84, yawDeg: 45 },
      intrinsics: {
        focalLengthMm: 24,
        sensorWidthMm: 35.9,
        sensorHeightMm: 24.0,
        imageWidthPx: 3840,
        imageHeightPx: 2160,
      },
      groundSpeedMps: 14,
    };
    const syntheticFrame: UavTelemetryFrame = {
      ...baseFrame,
      gnss: { ...baseFrame.gnss, altAglM: testAltM },
      attitude: { ...baseFrame.attitude, pitchDeg: testPitchDeg },
      intrinsics: { ...baseFrame.intrinsics, focalLengthMm: testFocalMm },
    };
    return projectPixelToGround(syntheticFrame, 2140, 960);
  }, [frames, testAltM, testPitchDeg, testFocalMm]);

  return (
    <div className="space-y-4">
      {/* KPI Header Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div
          className={`rounded-xl border p-3 ${
            accuracy.meetsIsro10mTarget
              ? 'border-emerald-500/35 bg-emerald-950/20'
              : 'border-red-500/35 bg-red-950/20'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Mean Positional Error</span>
            {accuracy.meetsIsro10mTarget ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-400" />
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-white">
              {accuracy.meanPositionalErrorM.toFixed(2)}m
            </span>
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                accuracy.meetsIsro10mTarget
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-red-500/20 text-red-300'
              }`}
            >
              {accuracy.meetsIsro10mTarget ? '≤ 10m TARGET PASS' : '> 10m BREACH'}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1221] p-3">
          <div className="text-[11px] text-slate-400">RMSE / CE90</div>
          <div className="mt-1 text-xl font-bold font-mono text-cyan-300">
            {accuracy.rmseM.toFixed(2)}m{' '}
            <span className="text-xs text-slate-400 font-normal">
              / {accuracy.p90ErrorM.toFixed(2)}m
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1221] p-3">
          <div className="text-[11px] text-slate-400">Within ≤10m Target</div>
          <div className="mt-1 text-xl font-bold font-mono text-emerald-300">
            {accuracy.within10mTargetPct}%
          </div>
          <div className="text-[10px] text-slate-500">
            {accuracy.sampleCount} DGPS checkpoints
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1221] p-3">
          <div className="text-[11px] text-slate-400">Mean Ground GSD</div>
          <div className="mt-1 text-xl font-bold font-mono text-amber-300">
            {accuracy.meanGsdCm.toFixed(2)} cm/px
          </div>
          <div className="text-[10px] text-slate-500">Max error: {accuracy.maxErrorM}m</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1221] p-3">
          <div className="text-[11px] text-slate-400">Validated Coordinates</div>
          <div className="mt-1 text-xl font-bold font-mono text-slate-100">
            {detections.filter((d) => d.validated_bounds).length}/{detections.length}
          </div>
          <div className="text-[10px] text-slate-500">WGS84 Bounds Guardrail</div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-cyan-500/20 bg-[#0b1221] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Positional Error Distribution (Metres)
              </h3>
              <p className="text-[11px] text-slate-400">
                Residual error histogram vs ISRO 10m operational tolerance
              </p>
            </div>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={accuracy.errorBuckets}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="range" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#38bdf8',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {accuracy.errorBuckets.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.targetLimit ? '#10b981' : '#ef4444'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-cyan-500/20 bg-[#0b1221] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Per-Detection Error Trajectory vs 10m Ceiling
              </h3>
              <p className="text-[11px] text-slate-400">
                Haversine residual (m) across UAV flight sequence
              </p>
            </div>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={accuracy.frameErrors}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="id" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 12]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#38bdf8',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={10}
                  stroke="#ef4444"
                  strokeDasharray="4 4"
                  label={{ value: '10m Limit', fill: '#f87171', fontSize: 10 }}
                />
                <Line
                  type="monotone"
                  dataKey="errorM"
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#22d3ee' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Live Photogrammetric Calibration Sandbox */}
      <div className="rounded-xl border border-cyan-500/20 bg-[#0b1221] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-slate-100">
              Live Ray-Ground Georeferencing Sensitivity Simulator
            </h3>
          </div>
          <span className="text-[11px] font-mono text-cyan-300">
            NED Rotation Matrix + WGS84 Ellipsoid Projection
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              UAV Altitude AGL: <strong className="text-white">{testAltM} m</strong>
            </label>
            <input
              type="range"
              min={50}
              max={300}
              value={testAltM}
              onChange={(e) => setTestAltM(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              Gimbal Pitch: <strong className="text-white">{testPitchDeg}°</strong>
            </label>
            <input
              type="range"
              min={-90}
              max={-45}
              value={testPitchDeg}
              onChange={(e) => setTestPitchDeg(Number(e.target.value))}
              className="w-full accent-amber-400"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              Focal Length: <strong className="text-white">{testFocalMm} mm</strong>
            </label>
            <input
              type="range"
              min={12}
              max={85}
              value={testFocalMm}
              onChange={(e) => setTestFocalMm(Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>
          <div className="rounded-lg border border-slate-700 bg-slate-900/90 p-2.5 font-mono text-[11px]">
            <div className="flex items-center gap-1 text-cyan-300 font-semibold">
              <Crosshair className="h-3.5 w-3.5" /> Projected Pixel (2140, 960)
            </div>
            <div className="mt-1 text-slate-200">
              {liveProbe.latitude.toFixed(6)}°N, {liveProbe.longitude.toFixed(6)}°E
            </div>
            <div className="text-slate-400">
              Slant: {liveProbe.estimatedRangeM}m • GSD: {liveProbe.gsdCmPerPx} cm/px
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
