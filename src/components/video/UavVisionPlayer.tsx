'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Cpu,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Video,
} from 'lucide-react';
import {
  EdgeGpuProfile,
  EdgeGpuStatus,
  GeoreferencedDetection,
  ObjectClass,
  UavTelemetryFrame,
} from '@/types/aegis';

interface UavVisionPlayerProps {
  frames: UavTelemetryFrame[];
  detections: GeoreferencedDetection[];
  edgeGpu: EdgeGpuStatus;
  activeFrameId: number;
  selectedDetectionId: string | null;
  uploadedMedia: {
    url: string;
    kind: 'mp4' | 'webm' | 'png' | 'jpeg' | 'tiff';
    filename: string;
  } | null;
  onFrameChange: (frameId: number) => void;
  onSelectDetection: (det: GeoreferencedDetection) => void;
  onUpdateEdgeConfig: (profile: EdgeGpuProfile, threshold: number) => void;
}

const CLASS_COLORS: Record<ObjectClass, string> = {
  person: '#ef4444',
  damaged_building: '#f97316',
  blocked_road: '#f43f5e',
  vehicle: '#f59e0b',
  flooded_zone: '#06b6d4',
};

const CLASS_LABELS: Record<ObjectClass, string> = {
  person: 'People',
  damaged_building: 'Damaged Bldg',
  blocked_road: 'Blocked Rd',
  vehicle: 'Vehicles',
  flooded_zone: 'Flood Zone',
};

export default function UavVisionPlayer({
  frames,
  detections,
  edgeGpu,
  activeFrameId,
  selectedDetectionId,
  uploadedMedia,
  onFrameChange,
  onSelectDetection,
  onUpdateEdgeConfig,
}: UavVisionPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastEmittedFrameRef = useRef<number>(activeFrameId);

  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [showBoxes, setShowBoxes] = useState<boolean>(true);
  const [thermalContrast, setThermalContrast] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [visibleClasses, setVisibleClasses] = useState<Record<ObjectClass, boolean>>({
    person: true,
    vehicle: true,
    damaged_building: true,
    blocked_road: true,
    flooded_zone: true,
  });

  const maxTimeSec = useMemo(() => {
    if (frames.length === 0) return 24;
    return Math.max(24, frames[frames.length - 1].timestampSec + 1.8);
  }, [frames]);

  const currentFrame = useMemo(() => {
    if (frames.length === 0) return null;
    let best = frames[0];
    for (const f of frames) {
      if (f.timestampSec <= currentTimeSec + 0.05) {
        best = f;
      }
    }
    return best;
  }, [frames, currentTimeSec]);

  // Sync active frame upward when playhead advances
  useEffect(() => {
    if (currentFrame && currentFrame.frameId !== lastEmittedFrameRef.current) {
      lastEmittedFrameRef.current = currentFrame.frameId;
      onFrameChange(currentFrame.frameId);
    }
  }, [currentFrame, onFrameChange]);

  // Jump playhead only when user selects a different frame externally (e.g., clicking map pin)
  useEffect(() => {
    if (activeFrameId === lastEmittedFrameRef.current) return;
    lastEmittedFrameRef.current = activeFrameId;
    const target = frames.find((f) => f.frameId === activeFrameId);
    if (target) {
      setCurrentTimeSec(target.timestampSec);
    }
  }, [activeFrameId, frames]);

  // Sync play/pause & speed when uploaded MP4/WebM video is mounted
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !uploadedMedia || (uploadedMedia.kind !== 'mp4' && uploadedMedia.kind !== 'webm')) {
      return;
    }
    vid.playbackRate = playbackSpeed;
    if (isPlaying) {
      void vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isPlaying, playbackSpeed, uploadedMedia]);

  // Smooth animation clock for synthetic UAV feed
  useEffect(() => {
    if (!isPlaying || (uploadedMedia && (uploadedMedia.kind === 'mp4' || uploadedMedia.kind === 'webm'))) {
      return;
    }
    let last = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * playbackSpeed;
      last = now;
      setCurrentTimeSec((prev) => {
        const next = prev + dt;
        return next >= maxTimeSec ? 0 : next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackSpeed, maxTimeSec, uploadedMedia]);

  const activeDetections = useMemo(() => {
    const fid = currentFrame?.frameId ?? 1;
    return detections.filter(
      (d) =>
        d.confidence >= edgeGpu.confidenceThreshold &&
        visibleClasses[d.object_class] &&
        Math.abs(d.frameId - fid) <= 1
    );
  }, [detections, currentFrame, edgeGpu.confidenceThreshold, visibleClasses]);

  // Procedural synthetic aerial Cyclone Odisha coastline/urban canvas renderer
  useEffect(() => {
    if (uploadedMedia) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const progress = currentTimeSec / maxTimeSec;
    const panY = progress * 480;

    // Base flooded coastal earth / silt background
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    if (thermalContrast) {
      bgGrad.addColorStop(0, '#0f172a');
      bgGrad.addColorStop(0.55, '#1e1b4b');
      bgGrad.addColorStop(1, '#312e81');
    } else {
      bgGrad.addColorStop(0, '#13242b');
      bgGrad.addColorStop(0.5, '#1b2e35');
      bgGrad.addColorStop(1, '#102027');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Coastal surge water strip on right-bottom
    ctx.save();
    ctx.fillStyle = thermalContrast ? 'rgba(6, 182, 212, 0.35)' : 'rgba(14, 74, 96, 0.72)';
    ctx.beginPath();
    ctx.moveTo(W * 0.62, 0);
    for (let y = 0; y <= H; y += 24) {
      const wave = Math.sin((y + panY) * 0.04) * 18;
      ctx.lineTo(W * 0.68 + wave, y);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(W, 0);
    ctx.closePath();
    ctx.fill();

    // Surge foam lines
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.32)';
    ctx.lineWidth = 1.5;
    for (let s = 0; s < 3; s++) {
      ctx.beginPath();
      for (let y = 0; y <= H; y += 20) {
        const wave = Math.sin((y + panY + s * 45) * 0.045) * 14;
        const x = W * (0.69 + s * 0.07) + wave;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Urban road arterial + feeder lanes scrolling smoothly
    ctx.save();
    const roadOffset = panY % 180;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(W * 0.42, -40);
    ctx.lineTo(W * 0.48, H + 40);
    ctx.stroke();

    ctx.strokeStyle = '#64748b';
    ctx.setLineDash([12, 10]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W * 0.42, -40 + roadOffset);
    ctx.lineTo(W * 0.48, H + 40 + roadOffset);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cross streets
    for (let r = -1; r < 5; r++) {
      const y = r * 140 + (panY % 140);
      ctx.strokeStyle = '#293548';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(W * 0.66, y + 18);
      ctx.stroke();
    }
    ctx.restore();

    // Rooftop blocks & debris texture
    for (let b = 0; b < 18; b++) {
      const bx = ((b * 97) % Math.floor(W * 0.56)) + 36;
      const by = ((b * 131 + Math.floor(panY * 0.9)) % (H + 90)) - 45;
      const bw = 38 + (b % 3) * 16;
      const bh = 26 + (b % 4) * 12;

      ctx.fillStyle =
        b % 4 === 0
          ? 'rgba(185, 28, 28, 0.55)'
          : b % 3 === 0
          ? 'rgba(180, 83, 9, 0.5)'
          : 'rgba(51, 65, 85, 0.85)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, bw, bh);
    }

    // Floodwater pockets around active detections
    for (const det of activeDetections) {
      const [dx, dy, dw, dh] = det.bounding_box;
      const sx = (dx / 3840) * W;
      const sy = (dy / 2160) * H;
      const sw = Math.max(24, (dw / 3840) * W);
      const sh = Math.max(20, (dh / 2160) * H);

      if (det.object_class === 'flooded_zone') {
        ctx.fillStyle = 'rgba(6, 182, 212, 0.25)';
        ctx.beginPath();
        ctx.ellipse(sx + sw / 2, sy + sh / 2, sw * 0.6, sh * 0.55, 0.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (det.object_class === 'person') {
        // High-contrast survivor clusters
        ctx.fillStyle = thermalContrast ? '#fde047' : '#f87171';
        for (let p = 0; p < 4; p++) {
          ctx.beginPath();
          ctx.arc(sx + sw * 0.25 + p * 6, sy + sh * 0.5 + (p % 2) * 5, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Tactical UAV sensor reticle
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 22, H / 2);
    ctx.lineTo(W / 2 - 6, H / 2);
    ctx.moveTo(W / 2 + 6, H / 2);
    ctx.lineTo(W / 2 + 22, H / 2);
    ctx.moveTo(W / 2, H / 2 - 22);
    ctx.lineTo(W / 2, H / 2 - 6);
    ctx.moveTo(W / 2, H / 2 + 6);
    ctx.lineTo(W / 2, H / 2 + 22);
    ctx.stroke();
  }, [currentTimeSec, maxTimeSec, thermalContrast, activeDetections, uploadedMedia]);

  const toggleClass = (cls: ObjectClass) => {
    setVisibleClasses((prev) => ({ ...prev, [cls]: !prev[cls] }));
  };

  return (
    <div className="flex flex-col rounded-xl border border-cyan-500/20 bg-[#0b1221] shadow-xl overflow-hidden">
      {/* Edge-GPU Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-[#080f1d] px-3 py-2">
        <div className="flex items-center gap-2">
          <Video className="h-4 w-4 text-cyan-400" />
          <span className="text-xs font-semibold tracking-wide text-slate-100 uppercase">
            UAV Edge-CV Optical Stream
          </span>
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300 border border-emerald-500/30">
            {uploadedMedia ? `FILE: ${uploadedMedia.filename}` : 'LIVE SYNTHETIC FEED'}
          </span>
        </div>

        {/* Edge-GPU Inference Pill */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 rounded-md border border-cyan-500/25 bg-slate-900/80 px-2 py-0.5">
            <Cpu className="h-3.5 w-3.5 text-cyan-400" />
            <select
              aria-label="Edge GPU Profile"
              value={edgeGpu.profile}
              onChange={(e) =>
                onUpdateEdgeConfig(
                  e.target.value as EdgeGpuProfile,
                  edgeGpu.confidenceThreshold
                )
              }
              className="bg-transparent text-cyan-200 font-medium focus:outline-none cursor-pointer"
            >
              <option value="tensorrt_int8" className="bg-slate-900">
                TensorRT INT8 (34.2 FPS)
              </option>
              <option value="onnx_fp16" className="bg-slate-900">
                ONNX FP16 (21.8 FPS)
              </option>
              <option value="pytorch_fp32" className="bg-slate-900">
                PyTorch FP32 (9.4 FPS)
              </option>
            </select>
          </div>
          <span className="rounded bg-slate-800/90 px-2 py-0.5 font-mono text-emerald-300">
            {edgeGpu.fps.toFixed(1)} FPS • {edgeGpu.latencyMs}ms
          </span>
          <span className="hidden sm:inline rounded bg-slate-800/90 px-2 py-0.5 font-mono text-slate-300">
            VRAM {edgeGpu.vramUsedGb}/{edgeGpu.vramTotalGb}GB
          </span>
        </div>
      </div>

      {/* Video / Canvas Viewport with SVG Bounding Boxes */}
      <div className="relative w-full aspect-video bg-black overflow-hidden">
        {uploadedMedia ? (
          uploadedMedia.kind === 'mp4' || uploadedMedia.kind === 'webm' ? (
            <video
              ref={videoRef}
              src={uploadedMedia.url}
              controls
              className={`h-full w-full object-cover ${
                thermalContrast ? 'contrast-150 saturate-150 hue-rotate-180' : ''
              }`}
              onTimeUpdate={(e) => setCurrentTimeSec(e.currentTarget.currentTime)}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={uploadedMedia.url}
              alt="Uploaded UAV aerial frame"
              className={`h-full w-full object-cover ${
                thermalContrast ? 'contrast-150 saturate-150 hue-rotate-180' : ''
              }`}
            />
          )
        ) : (
          <canvas
            ref={canvasRef}
            width={960}
            height={540}
            className="h-full w-full object-cover"
          />
        )}

        {/* SVG Bounding Box Overlay */}
        {showBoxes && (
          <svg
            viewBox="0 0 3840 2160"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {activeDetections.map((det) => {
              const [x, y, w, h] = det.bounding_box;
              const color = CLASS_COLORS[det.object_class];
              const isSelected = det.id === selectedDetectionId;
              const opacity = det.frameId === currentFrame?.frameId ? 0.95 : 0.42;

              return (
                <g
                  key={det.id}
                  style={{ opacity, cursor: 'pointer', pointerEvents: 'auto' }}
                  onClick={() => onSelectDetection(det)}
                >
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    fill={isSelected ? `${color}33` : `${color}14`}
                    stroke={color}
                    strokeWidth={isSelected ? 10 : 6}
                    strokeDasharray={det.frameId === currentFrame?.frameId ? undefined : '18 10'}
                  />
                  <rect
                    x={x}
                    y={Math.max(0, y - 54)}
                    width={Math.max(260, w * 0.9)}
                    height={52}
                    fill={color}
                  />
                  <text
                    x={x + 12}
                    y={Math.max(38, y - 15)}
                    fill="#050912"
                    fontSize="34"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {det.id} {det.object_class.toUpperCase()} {(det.confidence * 100).toFixed(0)}%
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        {/* Telemetry HUD Overlay */}
        {currentFrame && (
          <div className="pointer-events-none absolute top-2 left-2 flex flex-wrap gap-1.5 text-[10px] font-mono">
            <span className="rounded bg-slate-950/80 px-2 py-0.5 text-cyan-300 border border-cyan-500/30">
              FRM #{String(currentFrame.frameId).padStart(2, '0')} •{' '}
              {currentFrame.gnss.lat.toFixed(5)}°N {currentFrame.gnss.lon.toFixed(5)}°E
            </span>
            <span className="rounded bg-slate-950/80 px-2 py-0.5 text-slate-200 border border-slate-700">
              ALT {currentFrame.gnss.altAglM}m AGL • P:{currentFrame.attitude.pitchDeg}° R:
              {currentFrame.attitude.rollDeg}° Y:{currentFrame.attitude.yawDeg}°
            </span>
          </div>
        )}

        <div className="pointer-events-none absolute bottom-2 right-2 rounded bg-slate-950/85 px-2 py-0.5 font-mono text-[10px] text-emerald-300 border border-emerald-500/30">
          ACTIVE OVERLAYS: {activeDetections.length} • CONF ≥{' '}
          {(edgeGpu.confidenceThreshold * 100).toFixed(0)}%
        </div>
      </div>

      {/* Controls & Class Toggle Bar */}
      <div className="flex flex-col gap-2 border-t border-slate-800/80 bg-[#080f1d] px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1 rounded bg-cyan-600/20 px-2.5 py-1 text-xs font-medium text-cyan-300 border border-cyan-500/30 hover:bg-cyan-600/30 transition"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => setCurrentTimeSec(0)}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-xs text-slate-300 hover:bg-slate-700"
              title="Reset UAV timeline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPlaybackSpeed((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1))}
              className="rounded bg-slate-800 px-2 py-1 text-[11px] font-mono text-slate-300 hover:bg-slate-700"
            >
              {playbackSpeed}x
            </button>
            <input
              aria-label="UAV Video Timeline"
              type="range"
              min={0}
              max={maxTimeSec}
              step={0.1}
              value={currentTimeSec}
              onChange={(e) => {
                const nextSec = Number(e.target.value);
                setCurrentTimeSec(nextSec);
                if (videoRef.current) {
                  videoRef.current.currentTime = nextSec;
                }
              }}
              className="w-24 sm:w-36 accent-cyan-400 cursor-pointer"
            />
            <span className="font-mono text-[11px] text-slate-400">
              {currentTimeSec.toFixed(1)}s
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBoxes((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium border transition ${
                showBoxes
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
            >
              {showBoxes ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
              BBoxes
            </button>
            <button
              type="button"
              onClick={() => setThermalContrast((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium border transition ${
                thermalContrast
                  ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
            >
              <Activity className="h-3 w-3" />
              IR Contrast
            </button>
          </div>
        </div>

        {/* Confidence Slider + Object Class Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/60">
          <div className="flex flex-wrap items-center gap-1">
            {(Object.keys(CLASS_LABELS) as ObjectClass[]).map((cls) => {
              const active = visibleClasses[cls];
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => toggleClass(cls)}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border transition ${
                    active
                      ? 'bg-slate-900 text-slate-100 border-slate-600'
                      : 'bg-slate-950 text-slate-500 border-slate-800 opacity-60'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: CLASS_COLORS[cls] }}
                  />
                  {CLASS_LABELS[cls]}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <Sliders className="h-3 w-3 text-cyan-400" />
            <span className="text-slate-400">Conf:</span>
            <input
              aria-label="Confidence Threshold"
              type="range"
              min={0.25}
              max={0.95}
              step={0.05}
              value={edgeGpu.confidenceThreshold}
              onChange={(e) =>
                onUpdateEdgeConfig(edgeGpu.profile, Number(e.target.value))
              }
              className="w-20 accent-emerald-400 cursor-pointer"
            />
            <span className="font-mono text-emerald-300">
              {(edgeGpu.confidenceThreshold * 100).toFixed(0)}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
