'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Activity,
  AlertTriangle,
  Ban,
  BookOpen,
  CheckCircle2,
  Cross,
  Download,
  Eye,
  FileSpreadsheet,
  Flame,
  Globe2,
  Home,
  Layers,
  Lock,
  Map as MapIcon,
  MapPin,
  Navigation,
  Radio,
  Satellite,
  Shield,
  ShieldCheck,
  Upload,
  Waves,
  Zap,
} from 'lucide-react';
import AccuracyDashboard from '@/components/analytics/AccuracyDashboard';
import AgentPipelinePanel from '@/components/agents/AgentPipelinePanel';
import DispatchPanel from '@/components/dispatch/DispatchPanel';
import { MapLayerVisibility } from '@/components/map/TacticalMap';
import ArchitectureModal from '@/components/modals/ArchitectureModal';
import ReportFloodModal from '@/components/modals/ReportFloodModal';
import SecurityComplianceModal from '@/components/modals/SecurityComplianceModal';
import UploadIngestModal from '@/components/modals/IngestModal';
import FloodInfoCard from '@/components/map/FloodInfoCard';
import UavVisionPlayer from '@/components/video/UavVisionPlayer';
import { INDIA_VIEWPORT } from '@/lib/geo/mapProviders';
import {
  AuditEvent,
  EdgeGpuProfile,
  GeoreferencedDetection,
  MapBaseMode,
  MissionStateSnapshot,
  SensorLayerId,
  SessionUser,
  UserRole,
} from '@/types/aegis';

const TacticalMap = dynamic(() => import('@/components/map/TacticalMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[340px] items-center justify-center rounded-xl border border-cyan-500/20 bg-[#060d1b] text-xs text-cyan-300">
      Initializing Geospatial Map Engine...
    </div>
  ),
});

interface CommandCenterProps {
  initialMission: MissionStateSnapshot;
}

export default function CommandCenter({ initialMission }: CommandCenterProps) {
  const [mission, setMission] = useState<MissionStateSnapshot>(initialMission);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [csrfToken, setCsrfToken] = useState<string>('');
  const [auditLog, setAuditLog] = useState<AuditEvent[]>([]);
  const [auditIntegrity, setAuditIntegrity] = useState<{
    intact: boolean;
    totalEntries: number;
    headHash: string;
  }>({ intact: true, totalEntries: 0, headHash: '0'.repeat(64) });

  const [activeFrameId, setActiveFrameId] = useState<number>(1);
  const [selectedDetection, setSelectedDetection] =
    useState<GeoreferencedDetection | null>(initialMission.detections[1] ?? null);
  const [centerTab, setCenterTab] = useState<'split' | 'accuracy' | 'records'>('split');

  const [uiMode, setUiMode] = useState<'simple' | 'advanced'>('simple');
  const [mapViewport, setMapViewport] = useState<{
    center: [number, number];
    zoom: number;
  }>({
    center: INDIA_VIEWPORT.center,
    zoom: INDIA_VIEWPORT.zoom,
  });
  const [showFloodCard, setShowFloodCard] = useState<boolean>(false);
  const [showReportModal, setShowReportModal] = useState<boolean>(false);
  const [pickLocationMode, setPickLocationMode] = useState<boolean>(false);
  const [pickedLocation, setPickedLocation] = useState<{
    lat: number;
    lon: number;
    name: string;
  }>({
    lat: initialMission.activeFloodReport.lat,
    lon: initialMission.activeFloodReport.lon,
    name: initialMission.activeFloodReport.locationName,
  });

  const [showIngestModal, setShowIngestModal] = useState<boolean>(false);
  const [showSecurityModal, setShowSecurityModal] = useState<boolean>(false);
  const [showArchModal, setShowArchModal] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authRoleCandidate, setAuthRoleCandidate] = useState<UserRole>('Commander');
  const [authPasscode, setAuthPasscode] = useState<string>('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAgentBusy, setIsAgentBusy] = useState<boolean>(false);
  const [bannerAlert, setBannerAlert] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [uploadedMedia, setUploadedMedia] = useState<{
    url: string;
    kind: 'mp4' | 'webm' | 'png' | 'jpeg' | 'tiff';
    filename: string;
  } | null>(null);
  const [uploadedSatelliteUrl, setUploadedSatelliteUrl] = useState<string | null>(null);

  const [layers, setLayers] = useState<MapLayerVisibility>({
    baseMode: 'map',
    activeSensorLayer: 'sar_flood',
    showEoSensorOverlay: false,
    showFlightPath: false,
    showDetections: true,
    showFloodZones: true,
    showFloodReports: true,
    showBlockedRoads: true,
    showHospitals: true,
    showFireStations: true,
    showPoliceStations: true,
    showShelters: true,
    showSafeRoutes: true,
  });

  const refreshMissionAndAudit = useCallback(async () => {
    const res = await fetch('/api/mission', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setMission(data.mission);
      setAuditLog(data.auditLog ?? []);
      if (data.auditIntegrity) setAuditIntegrity(data.auditIntegrity);
    }
  }, []);

  // Boot signed JWT session & fetch initial audit trail
  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!active || !res.ok) return;
      const data = await res.json();
      setUser(data.user);
      setPermissions(data.permissions ?? []);
      setCsrfToken(data.csrfToken ?? '');
      await refreshMissionAndAudit();
    })();
    return () => {
      active = false;
    };
  }, [refreshMissionAndAudit]);

  const switchRole = async (role: UserRole, passcode: string) => {
    setAuthError(null);
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, passcode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || 'Authentication failed.');
      await refreshMissionAndAudit();
      return;
    }
    setUser(data.user);
    setPermissions(data.permissions ?? []);
    setCsrfToken(data.csrfToken ?? '');
    setShowAuthModal(false);
    setAuthPasscode('');
    setBannerAlert({
      type: 'ok',
      text: `Signed HS256 JWT authenticated for RBAC role "${role}" (${data.user.callsign}).`,
    });
    await refreshMissionAndAudit();
  };

  const triggerLiveDemo = async () => {
    setIsAgentBusy(true);
    setBannerAlert(null);
    try {
      const res = await fetch('/api/mission', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken,
        },
        body: JSON.stringify({
          confidenceThreshold: mission.edgeGpu.confidenceThreshold,
          edgeProfile: mission.edgeGpu.profile,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerAlert({ type: 'err', text: data.error || 'Demo trigger denied.' });
        return;
      }
      setMission(data.mission);
      setAuditLog(data.auditLog ?? []);
      if (data.auditIntegrity) setAuditIntegrity(data.auditIntegrity);
      setUploadedMedia(null);
      setUploadedSatelliteUrl(null);
      setActiveFrameId(1);
      setMapViewport({
        center: [
          data.mission.activeFloodReport.lat,
          data.mission.activeFloodReport.lon,
        ],
        zoom: 13,
      });
      setShowFloodCard(true);
      setBannerAlert({
        type: 'ok',
        text: `Live Cyclone/Flood Demo loaded: ${data.mission.detections.length} detections georeferenced (MPE ${data.mission.accuracy.meanPositionalErrorM}m).`,
      });
    } finally {
      setIsAgentBusy(false);
    }
  };

  const runAgents = async (
    directive = '',
    overrideProfile?: EdgeGpuProfile,
    overrideThreshold?: number
  ) => {
    setIsAgentBusy(true);
    setBannerAlert(null);
    try {
      const res = await fetch('/api/agents/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken,
        },
        body: JSON.stringify({
          confidenceThreshold:
            overrideThreshold ?? mission.edgeGpu.confidenceThreshold,
          edgeProfile: overrideProfile ?? mission.edgeGpu.profile,
          operatorDirective: directive || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerAlert({ type: 'err', text: data.error || 'Agent run failed.' });
        await refreshMissionAndAudit();
        return;
      }
      setMission(data.mission);
      setAuditLog(data.auditLog ?? []);
      if (data.auditIntegrity) setAuditIntegrity(data.auditIntegrity);
      setBannerAlert({
        type: 'ok',
        text: `5-Agent Pipeline completed: ${data.mission.dispatches.length} prioritized dispatch plans synthesized.`,
      });
    } finally {
      setIsAgentBusy(false);
    }
  };

  const handleDispatchAction = async (
    dispatchId: string,
    action: 'approve' | 'acknowledge'
  ) => {
    const res = await fetch('/api/dispatch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-csrf-token': csrfToken,
      },
      body: JSON.stringify({ dispatchId, action }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerAlert({
        type: 'err',
        text: data.error || `RBAC Denied (${res.status})`,
      });
      await refreshMissionAndAudit();
      return;
    }
    setMission(data.mission);
    setAuditLog(data.auditLog ?? []);
    if (data.auditIntegrity) setAuditIntegrity(data.auditIntegrity);
    setBannerAlert({
      type: 'ok',
      text: `Dispatch ${dispatchId} ${action === 'approve' ? 'APPROVED' : 'ACKNOWLEDGED'} and sealed in SHA-256 audit log.`,
    });
  };

  const handleExport = async (format: 'geojson' | 'csv') => {
    setBannerAlert(null);
    const res = await fetch(
      `/api/export?format=${format}&confidence=${mission.edgeGpu.confidenceThreshold}`
    );
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      setBannerAlert({
        type: 'err',
        text: errData.error || `Export blocked (${res.status})`,
      });
      await refreshMissionAndAudit();
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aegisearth-detections.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setBannerAlert({
      type: 'ok',
      text: `Exported ${format.toUpperCase()} detection records (logged to audit trail).`,
    });
    await refreshMissionAndAudit();
  };

  const totalExposed = useMemo(
    () =>
      mission.detections
        .filter((d) => d.confidence >= mission.edgeGpu.confidenceThreshold)
        .reduce((acc, d) => acc + (d.population_at_risk ?? 0), 0),
    [mission.detections, mission.edgeGpu.confidenceThreshold]
  );

  const blockedRoadsCount = useMemo(
    () => mission.roads.filter((r) => r.status === 'blocked').length,
    [mission.roads]
  );

  const currentRole: UserRole = user?.role ?? 'Viewer';

  const handleBaseModeChange = (mode: MapBaseMode) => {
    setLayers((prev) => ({ ...prev, baseMode: mode }));
  };

  const handleLocationPickedFromMap = async (lat: number, lon: number) => {
    setPickLocationMode(false);
    let resolvedName = `Location (${lat.toFixed(4)}, ${lon.toFixed(4)})`;
    try {
      const res = await fetch(`/api/geocode?lat=${lat}&lon=${lon}`);
      if (res.ok) {
        const data = (await res.json()) as { displayName?: string };
        if (data.displayName) resolvedName = data.displayName;
      }
    } catch {
      // Keep coordinate label
    }
    setPickedLocation({ lat, lon, name: resolvedName });
    setShowReportModal(true);
  };

  const openReportFloodFlow = () => {
    setPickedLocation({
      lat: mission.activeFloodReport.lat,
      lon: mission.activeFloodReport.lon,
      name: mission.activeFloodReport.locationName,
    });
    setShowReportModal(true);
  };

  const switchToAdvanced = () => {
    setUiMode('advanced');
    setMapViewport({
      center: [mission.activeFloodReport.lat, mission.activeFloodReport.lon],
      zoom: 14,
    });
    setLayers((prev) => ({
      ...prev,
      showFlightPath: true,
      showDetections: true,
    }));
  };

  const switchToSimple = () => {
    setUiMode('simple');
    setLayers((prev) => ({
      ...prev,
      showEoSensorOverlay: false,
      showFlightPath: false,
      showFloodZones: true,
    }));
  };

  if (uiMode === 'simple') {
    const simpleLayerPills: Array<{
      key: keyof MapLayerVisibility;
      label: string;
      tooltip: string;
      icon: React.ReactNode;
    }> = [
      {
        key: 'showFloodZones',
        label: 'Flooded Area',
        tooltip: 'Toggle flooded area overlays',
        icon: <Waves className="h-3.5 w-3.5 text-blue-600" />,
      },
      {
        key: 'showBlockedRoads',
        label: 'Blocked Roads',
        tooltip: 'Toggle blocked & flooded roads',
        icon: <Ban className="h-3.5 w-3.5 text-red-600" />,
      },
      {
        key: 'showHospitals',
        label: 'Hospitals',
        tooltip: 'Toggle nearby hospitals',
        icon: <Cross className="h-3.5 w-3.5 text-red-600" />,
      },
      {
        key: 'showFireStations',
        label: 'Fire',
        tooltip: 'Toggle fire & rescue stations',
        icon: <Flame className="h-3.5 w-3.5 text-orange-600" />,
      },
      {
        key: 'showPoliceStations',
        label: 'Police',
        tooltip: 'Toggle police stations',
        icon: <Shield className="h-3.5 w-3.5 text-blue-700" />,
      },
      {
        key: 'showShelters',
        label: 'Shelters',
        tooltip: 'Toggle relief shelters & helipads',
        icon: <Home className="h-3.5 w-3.5 text-emerald-600" />,
      },
      {
        key: 'showFloodReports',
        label: 'Reports',
        tooltip: 'Toggle reported flood pins',
        icon: <MapPin className="h-3.5 w-3.5 text-red-600" />,
      },
      {
        key: 'showSafeRoutes',
        label: 'Safe Routes',
        tooltip: 'Toggle recommended evacuation & rescue routes',
        icon: <Navigation className="h-3.5 w-3.5 text-emerald-600" />,
      },
    ];

    return (
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        {/* SIMPLE GOOGLE MAPS-STYLE HEADER */}
        <header className="sticky top-0 z-[700] border-b border-slate-200 bg-white/95 backdrop-blur-md px-3 sm:px-5 py-2 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                <Waves className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                  AegisEarth <span className="text-blue-600">India Flood Map</span>
                </h1>
                <p className="text-[11px] text-slate-500">
                  Interactive India &amp; Tamil Nadu street map with AI flood reporting
                </p>
              </div>
            </div>

            {/* Plain-Language SVG Map Layer Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {simpleLayerPills.map((pill) => {
                const active = Boolean(layers[pill.key]);
                return (
                  <button
                    key={pill.key}
                    type="button"
                    title={pill.tooltip}
                    onClick={() =>
                      setLayers((prev) => ({
                        ...prev,
                        [pill.key]: !prev[pill.key],
                      }))
                    }
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold transition cursor-pointer ${
                      active
                        ? 'border-blue-400 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    {pill.icon}
                    <span>{pill.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => void triggerLiveDemo()}
                disabled={isAgentBusy}
                title="Zoom to sample Puri coastal flood scenario"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Sample Flood</span>
              </button>

              <button
                type="button"
                onClick={switchToAdvanced}
                title="Open Advanced AI Analysis (5 Agents, UAV Vision, Satellite & Exports)"
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 font-bold text-white shadow-sm hover:bg-slate-800 transition cursor-pointer"
              >
                <Satellite className="h-3.5 w-3.5 text-cyan-400" />
                <span>Advanced AI Analysis</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSecurityModal(true)}
                title="View security protections and audit trail"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Protected</span>
              </button>
            </div>
          </div>
        </header>

        {/* FULL-SCREEN INTERACTIVE INDIA MAP */}
        <main className="relative flex-1 p-2 sm:p-3">
          <div className="h-[calc(100vh-84px)] min-h-[540px] w-full">
            <TacticalMap
              center={mapViewport.center}
              zoom={mapViewport.zoom}
              frames={mission.frames}
              activeFrameId={activeFrameId}
              detections={mission.detections}
              roads={mission.roads}
              facilities={mission.facilities}
              dispatches={mission.dispatches}
              floodZones={mission.floodZones}
              activeFloodReport={mission.activeFloodReport}
              confidenceThreshold={mission.edgeGpu.confidenceThreshold}
              selectedDetectionId={selectedDetection?.id ?? null}
              layers={layers}
              uploadedSatelliteUrl={uploadedSatelliteUrl}
              advancedMode={false}
              pickLocationMode={pickLocationMode}
              onBaseModeChange={handleBaseModeChange}
              onSelectDetection={(det) => setSelectedDetection(det)}
              onFloodMarkerClick={() => setShowFloodCard(true)}
              onOpenReportModal={openReportFloodFlow}
              onLocationPicked={(lat, lon) => void handleLocationPickedFromMap(lat, lon)}
              onCancelPickLocation={() => {
                setPickLocationMode(false);
                setShowReportModal(true);
              }}
              onViewportPreset={(nextCenter, nextZoom) =>
                setMapViewport({ center: nextCenter, zoom: nextZoom })
              }
            />
          </div>

          {/* FLOATING FLOOD SUMMARY CARD */}
          {showFloodCard ? (
            <div className="absolute bottom-20 left-5 sm:bottom-16 sm:left-6 z-[620] max-w-[calc(100vw-2.5rem)]">
              <FloodInfoCard
                report={mission.activeFloodReport}
                showSafeRoutes={layers.showSafeRoutes}
                onToggleSafeRoutes={() =>
                  setLayers((prev) => ({
                    ...prev,
                    showSafeRoutes: !prev.showSafeRoutes,
                  }))
                }
                onFocusLocation={() =>
                  setMapViewport({
                    center: [mission.activeFloodReport.lat, mission.activeFloodReport.lon],
                    zoom: 13,
                  })
                }
                onViewFullAnalysis={switchToAdvanced}
                onClose={() => setShowFloodCard(false)}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShowFloodCard(true);
                setMapViewport({
                  center: [mission.activeFloodReport.lat, mission.activeFloodReport.lon],
                  zoom: 13,
                });
              }}
              title="Open active flood report summary and zoom to location"
              className="absolute bottom-20 left-5 z-[620] inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-slate-900 shadow-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              <Waves className="h-4 w-4 text-blue-600" />
              <span>Active Report: {mission.activeFloodReport.title}</span>
            </button>
          )}
        </main>

        {/* SHARED MODALS */}
        <ReportFloodModal
          isOpen={showReportModal}
          csrfToken={csrfToken}
          initialLat={pickedLocation.lat}
          initialLon={pickedLocation.lon}
          initialLocationName={pickedLocation.name}
          onClose={() => setShowReportModal(false)}
          onRequestPickOnMap={() => {
            setShowReportModal(false);
            setPickLocationMode(true);
          }}
          onReportSubmitted={({ mission: nextMission, auditLog: nextLog, auditIntegrity: nextInt, media }) => {
            setMission(nextMission);
            setAuditLog(nextLog as AuditEvent[]);
            if (nextInt) {
              setAuditIntegrity(
                nextInt as { intact: boolean; totalEntries: number; headHash: string }
              );
            }
            if (media) {
              setUploadedMedia(media);
            }
            // Zoom automatically to the exact reported coordinates
            setMapViewport({
              center: [
                nextMission.activeFloodReport.lat,
                nextMission.activeFloodReport.lon,
              ],
              zoom: 13,
            });
            setShowFloodCard(true);
            setLayers((prev) => ({
              ...prev,
              showFloodZones: true,
              showFloodReports: true,
              showBlockedRoads: true,
              showHospitals: true,
              showFireStations: true,
              showPoliceStations: true,
              showShelters: true,
              showSafeRoutes: true,
            }));
          }}
        />

        <SecurityComplianceModal
          isOpen={showSecurityModal}
          onClose={() => setShowSecurityModal(false)}
          mission={mission}
          userRole={currentRole}
          auditLog={auditLog}
          auditIntegrity={auditIntegrity}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#050912] text-slate-100">
      {/* TOP COMMAND HEADER (ADVANCED AI VIEW) */}
      <header className="sticky top-0 z-[700] border-b border-cyan-500/20 bg-[#070d1a]/95 backdrop-blur-md px-3 sm:px-5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand & ISRO Banner */}
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-slate-950 font-black shadow-lg shadow-cyan-500/25">
              <Satellite className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white">
                  AegisEarth <span className="text-cyan-400">AI</span>
                </h1>
                <span className="rounded bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-orange-300 border border-orange-500/35">
                  ISRO DMSP • PROMPTWARS × TECHSPARK
                </span>
                <span className="hidden xl:inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-mono text-emerald-300 border border-emerald-500/30">
                  <Radio className="h-3 w-3 animate-pulse" /> {mission.missionId}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate max-w-xl">
                {mission.missionName}
              </p>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={switchToSimple}
              title="Return to Simple India Flood Map"
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-400/50 bg-blue-600/20 px-2.5 py-1.5 text-xs font-bold text-blue-200 hover:bg-blue-600/35 transition cursor-pointer"
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span>Simple Map</span>
            </button>

            <button
              type="button"
              onClick={() => void triggerLiveDemo()}
              disabled={isAgentBusy || !permissions.includes('ingest_data')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition shadow-sm shadow-emerald-500/25 disabled:opacity-40"
            >
              <Zap className="h-3.5 w-3.5" />
              1-Click Cyclone Demo
            </button>

            <button
              type="button"
              onClick={() => setShowIngestModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-950/30 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-900/40 transition"
            >
              <Upload className="h-3.5 w-3.5" />
              Ingest Data
            </button>

            <button
              type="button"
              onClick={() => setShowArchModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition"
            >
              <BookOpen className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden md:inline">Architecture</span>
            </button>

            {/* Security & Compliance Status Badge */}
            <button
              type="button"
              onClick={() => setShowSecurityModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/40 transition"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Security &amp; Audit</span>
              <span className="hidden sm:inline rounded bg-emerald-500/20 px-1 text-[10px] font-mono">
                {auditIntegrity.intact ? 'SHA256 OK' : 'WARN'}
              </span>
            </button>

            {/* RBAC Role Switcher (Passcode-Verified JWT Auth) */}
            <button
              type="button"
              onClick={() => {
                setAuthRoleCandidate(currentRole);
                setAuthError(null);
                setShowAuthModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-slate-900/90 px-2.5 py-1.5 text-xs font-semibold text-slate-100 hover:border-amber-400 transition"
              title="Authenticate / Switch RBAC Role"
            >
              <Lock className="h-3.5 w-3.5 text-amber-400" />
              <span>Role: {currentRole}</span>
            </button>

            {/* Export Actions */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handleExport('geojson')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-cyan-200 hover:bg-slate-800"
                title="Export GeoJSON (Commander/Analyst RBAC)"
              >
                <Download className="h-3.5 w-3.5" />
                GeoJSON
              </button>
              <button
                type="button"
                onClick={() => void handleExport('csv')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-slate-800"
                title="Export OWASP Formula-Neutralized CSV"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                CSV
              </button>
            </div>
          </div>
        </div>

        {/* Live Status / RBAC Feedback Toast Bar */}
        {bannerAlert && (
          <div
            className={`mt-2 flex items-center justify-between rounded-lg border px-3 py-1.5 text-xs ${
              bannerAlert.type === 'ok'
                ? 'border-emerald-500/35 bg-emerald-950/30 text-emerald-200'
                : 'border-red-500/45 bg-red-950/40 text-red-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {bannerAlert.type === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{bannerAlert.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerAlert(null)}
              className="text-[11px] opacity-75 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}
      </header>

      {/* 3-PANEL MISSION CONTROL WORKSPACE */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3">
        {/* LEFT PANEL: SATELLITE LAYERS + 5-AGENT PIPELINE */}
        <aside className="lg:col-span-3 flex flex-col gap-3">
          {/* Satellite & Tactical Layer Controls */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1221] p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-cyan-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  EO Satellite &amp; Map Layers
                </h2>
              </div>
              <button
                type="button"
                onClick={() =>
                  setLayers((l) => ({
                    ...l,
                    showEoSensorOverlay: !l.showEoSensorOverlay,
                  }))
                }
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] border transition ${
                  layers.showEoSensorOverlay
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <Globe2 className="h-3 w-3" />
                EO Swath
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'optical_pre', label: 'Opt Pre (LISS-IV)' },
                  { id: 'optical_post', label: 'Opt Post (Cartosat-3)' },
                  { id: 'sar_flood', label: 'SAR Flood (EOS-04)' },
                  { id: 'hysis_hyperspectral', label: 'HySIS Spectral' },
                ] as { id: SensorLayerId; label: string }[]
              ).map((sat) => (
                <button
                  key={sat.id}
                  type="button"
                  onClick={() =>
                    setLayers((prev) => ({
                      ...prev,
                      activeSensorLayer: sat.id,
                      showEoSensorOverlay: true,
                    }))
                  }
                  className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition ${
                    layers.activeSensorLayer === sat.id
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  {sat.label}
                </button>
              ))}
            </div>

            {(() => {
              const activeMeta = mission.satelliteLayers.find(
                (s) => s.id === layers.activeSensorLayer
              );
              if (!activeMeta) return null;
              return (
                <div className="rounded-lg border border-slate-800/90 bg-slate-950/70 p-2 text-[10px] text-slate-300 space-y-0.5">
                  <div className="flex items-center justify-between font-mono text-cyan-300">
                    <span>{activeMeta.sensor}</span>
                    <span>{activeMeta.resolutionM}m GSD</span>
                  </div>
                  <div className="text-slate-400 leading-snug">{activeMeta.description}</div>
                  <div className="font-mono text-[9px] text-slate-500">
                    Pass: {activeMeta.acquisitionTime} • Cloud: {activeMeta.cloudCoverPct}%
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-800/80 text-[10px]">
              {(
                [
                  { key: 'showFloodZones', label: 'Flood Zones' },
                  { key: 'showDetections', label: 'Detections' },
                  { key: 'showFlightPath', label: 'UAV Track' },
                  { key: 'showBlockedRoads', label: 'Blocked Roads' },
                  { key: 'showHospitals', label: 'Hospitals' },
                  { key: 'showShelters', label: 'Shelters' },
                  { key: 'showSafeRoutes', label: 'Rescue Routes' },
                ] as { key: keyof MapLayerVisibility; label: string }[]
              ).map((item) => {
                const active = Boolean(layers[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setLayers((prev) => ({
                        ...prev,
                        [item.key]: !prev[item.key],
                      }))
                    }
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 border transition ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                        : 'bg-slate-950 border-slate-800 text-slate-500'
                    }`}
                  >
                    <Eye className="h-2.5 w-2.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 5-Agent Reasoning Panel */}
          <section className="flex-1 rounded-xl border border-cyan-500/20 bg-[#0b1221] p-3">
            <AgentPipelinePanel
              traces={mission.agentTrace}
              isRunning={isAgentBusy}
              canRunAgents={permissions.includes('run_agents')}
              onRunAgents={(dir) => void runAgents(dir)}
            />
          </section>
        </aside>

        {/* CENTER PANEL: INTERACTIVE MAP + SPLIT-SCREEN UAV VIDEO / ACCURACY */}
        <section className="lg:col-span-6 flex flex-col gap-3">
          {/* Center View Switcher + Live Accuracy Pill */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0b1221] px-3 py-2">
            <div className="flex items-center gap-1.5">
              {[
                { id: 'split', label: 'Split Tactical Map + UAV Vision' },
                { id: 'accuracy', label: 'Georeferencing Accuracy (≤10m)' },
                { id: 'records', label: 'Georeferenced Detections' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCenterTab(t.id as typeof centerTab)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    centerTab === t.id
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono">
              <span
                className={`rounded px-2 py-0.5 border ${
                  mission.accuracy.meetsIsro10mTarget
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-red-500/15 border-red-500/35 text-red-300'
                }`}
              >
                MPE: {mission.accuracy.meanPositionalErrorM}m (≤10m)
              </span>
            </div>
          </div>

          {centerTab === 'split' && (
            <div className="flex flex-col gap-3 flex-1">
              <div className="h-[360px] lg:h-[380px]">
                <TacticalMap
                  center={mapViewport.center}
                  zoom={mapViewport.zoom}
                  frames={mission.frames}
                  activeFrameId={activeFrameId}
                  detections={mission.detections}
                  roads={mission.roads}
                  facilities={mission.facilities}
                  dispatches={mission.dispatches}
                  floodZones={mission.floodZones}
                  activeFloodReport={mission.activeFloodReport}
                  confidenceThreshold={mission.edgeGpu.confidenceThreshold}
                  selectedDetectionId={selectedDetection?.id ?? null}
                  layers={layers}
                  uploadedSatelliteUrl={uploadedSatelliteUrl}
                  advancedMode={true}
                  pickLocationMode={pickLocationMode}
                  onBaseModeChange={handleBaseModeChange}
                  onOpenReportModal={openReportFloodFlow}
                  onViewportPreset={(nextCenter, nextZoom) =>
                    setMapViewport({ center: nextCenter, zoom: nextZoom })
                  }
                  onLocationPicked={(lat, lon) => void handleLocationPickedFromMap(lat, lon)}
                  onCancelPickLocation={() => {
                    setPickLocationMode(false);
                    setShowReportModal(true);
                  }}
                  onSelectDetection={(det) => {
                    setSelectedDetection(det);
                    setActiveFrameId(det.frameId);
                  }}
                />
              </div>

              <UavVisionPlayer
                frames={mission.frames}
                detections={mission.detections}
                edgeGpu={mission.edgeGpu}
                activeFrameId={activeFrameId}
                selectedDetectionId={selectedDetection?.id ?? null}
                uploadedMedia={uploadedMedia}
                onFrameChange={setActiveFrameId}
                onSelectDetection={(det) => setSelectedDetection(det)}
                onUpdateEdgeConfig={(profile, threshold) => {
                  if (permissions.includes('run_agents')) {
                    void runAgents('', profile, threshold);
                  } else {
                    setMission((prev) => ({
                      ...prev,
                      edgeGpu: {
                        ...prev.edgeGpu,
                        profile,
                        confidenceThreshold: threshold,
                      },
                    }));
                  }
                }}
              />
            </div>
          )}

          {centerTab === 'accuracy' && (
            <AccuracyDashboard
              accuracy={mission.accuracy}
              frames={mission.frames}
              detections={mission.detections}
            />
          )}

          {centerTab === 'records' && (
            <div className="rounded-xl border border-cyan-500/20 bg-[#0b1221] overflow-hidden">
              <div className="border-b border-slate-800 px-4 py-2.5 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200">
                  Georeferenced Detections ({mission.detections.length} records)
                </span>
                <span className="text-[11px] text-slate-400">
                  Click any row to inspect &amp; jump UAV frame
                </span>
              </div>
              <div className="max-h-[620px] overflow-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-slate-900 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="px-3 py-2">ID</th>
                      <th className="px-3 py-2">Class</th>
                      <th className="px-3 py-2">Severity</th>
                      <th className="px-3 py-2">Lat / Lon</th>
                      <th className="px-3 py-2">Error</th>
                      <th className="px-3 py-2">Conf</th>
                      <th className="px-3 py-2">Sector</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {mission.detections.map((d) => (
                      <tr
                        key={d.id}
                        onClick={() => {
                          setSelectedDetection(d);
                          setActiveFrameId(d.frameId);
                          setCenterTab('split');
                        }}
                        className="cursor-pointer hover:bg-slate-800/50"
                      >
                        <td className="px-3 py-2 font-mono text-cyan-300">{d.id}</td>
                        <td className="px-3 py-2 font-medium text-slate-200">
                          {d.object_class}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              d.damage_severity === 'destroyed'
                                ? 'bg-red-500/20 text-red-300'
                                : d.damage_severity === 'severe'
                                ? 'bg-orange-500/20 text-orange-300'
                                : d.damage_severity === 'moderate'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {d.damage_severity}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-300">
                          {d.latitude.toFixed(5)}, {d.longitude.toFixed(5)}
                        </td>
                        <td className="px-3 py-2 font-mono text-emerald-300">
                          {d.positional_error_m !== undefined
                            ? `${d.positional_error_m}m`
                            : '—'}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-300">
                          {(d.confidence * 100).toFixed(0)}%
                        </td>
                        <td className="px-3 py-2 text-slate-400">{d.sector_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT PANEL: METRICS + RESOURCE DISPATCH + INSPECTOR */}
        <aside className="lg:col-span-3 flex flex-col gap-3">
          {/* Quick Situation KPI Cards */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-2.5">
              <div className="text-[10px] text-slate-400">Exposed Pop</div>
              <div className="text-lg font-extrabold font-mono text-red-300">
                {totalExposed}
              </div>
            </div>
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-2.5">
              <div className="text-[10px] text-slate-400">Blocked Rds</div>
              <div className="text-lg font-extrabold font-mono text-amber-300">
                {blockedRoadsCount}/{mission.roads.length}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-2.5">
              <div className="text-[10px] text-slate-400">Mean Error</div>
              <div className="text-lg font-extrabold font-mono text-emerald-300">
                {mission.accuracy.meanPositionalErrorM}m
              </div>
            </div>
          </div>

          {/* Selected Detection Photogrammetric Inspector */}
          {selectedDetection && (
            <div className="rounded-xl border border-cyan-500/25 bg-[#0b1221] p-3 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold text-cyan-300">
                  <Activity className="h-3.5 w-3.5" />
                  Selected: {selectedDetection.id} ({selectedDetection.object_class})
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  Frame #{selectedDetection.frameId}
                </span>
              </div>
              <div className="text-slate-200 font-medium">
                {selectedDetection.sector_name}
              </div>
              <div className="grid grid-cols-2 gap-1 font-mono text-[10px] text-slate-300 bg-slate-950/70 p-2 rounded border border-slate-800">
                <span>Lat: {selectedDetection.latitude.toFixed(6)}</span>
                <span>Lon: {selectedDetection.longitude.toFixed(6)}</span>
                <span>
                  Err:{' '}
                  {selectedDetection.positional_error_m !== undefined
                    ? `${selectedDetection.positional_error_m}m`
                    : 'N/A'}
                </span>
                <span>GSD: {selectedDetection.gsd_cm_per_px} cm/px</span>
              </div>
              {selectedDetection.notes && (
                <p className="text-slate-400 leading-snug">{selectedDetection.notes}</p>
              )}
            </div>
          )}

          {/* Resource Dispatch Recommendations */}
          <section className="flex-1 rounded-xl border border-cyan-500/20 bg-[#0b1221] p-3 overflow-y-auto">
            <DispatchPanel
              dispatches={mission.dispatches}
              userRole={currentRole}
              onDispatchAction={handleDispatchAction}
            />
          </section>
        </aside>
      </main>

      {/* MODALS */}
      <UploadIngestModal
        isOpen={showIngestModal}
        csrfToken={csrfToken}
        canIngest={permissions.includes('ingest_data')}
        onClose={() => setShowIngestModal(false)}
        onMissionUpdated={(m, log, integrity) => {
          setMission(m);
          setAuditLog(log as AuditEvent[]);
          if (integrity) {
            setAuditIntegrity(
              integrity as { intact: boolean; totalEntries: number; headHash: string }
            );
          }
        }}
        onMediaMounted={(media) => {
          if (media.layerType === 'satellite_tile' && media.kind !== 'mp4' && media.kind !== 'webm') {
            setUploadedSatelliteUrl(media.url);
          } else {
            setUploadedMedia({
              url: media.url,
              kind: media.kind,
              filename: media.filename,
            });
          }
          setCenterTab('split');
        }}
        onTriggerDemo={triggerLiveDemo}
      />

      <SecurityComplianceModal
        isOpen={showSecurityModal}
        onClose={() => setShowSecurityModal(false)}
        mission={mission}
        userRole={currentRole}
        auditLog={auditLog}
        auditIntegrity={auditIntegrity}
      />

      <ArchitectureModal
        isOpen={showArchModal}
        onClose={() => setShowArchModal(false)}
      />

      <ReportFloodModal
        isOpen={showReportModal}
        csrfToken={csrfToken}
        initialLat={pickedLocation.lat}
        initialLon={pickedLocation.lon}
        initialLocationName={pickedLocation.name}
        onClose={() => setShowReportModal(false)}
        onRequestPickOnMap={() => {
          setShowReportModal(false);
          setPickLocationMode(true);
        }}
        onReportSubmitted={({ mission: nextMission, auditLog: nextLog, auditIntegrity: nextInt, media }) => {
          setMission(nextMission);
          setAuditLog(nextLog as AuditEvent[]);
          if (nextInt) {
            setAuditIntegrity(
              nextInt as { intact: boolean; totalEntries: number; headHash: string }
            );
          }
          if (media) {
            setUploadedMedia(media);
          }
          setMapViewport({
            center: [
              nextMission.activeFloodReport.lat,
              nextMission.activeFloodReport.lon,
            ],
            zoom: 14,
          });
        }}
      />

      {showAuthModal && (
        <div className="fixed inset-0 z-[1050] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/35 bg-[#0b1221] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 bg-[#080f1d] px-4 py-3">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-400" />
                <h2 className="text-sm font-bold text-white">
                  RBAC Operator Authentication (JWT)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <p className="text-slate-400">
                Role elevation requires server-side scrypt passcode verification before issuing a
                signed HS256 JWT cookie.
              </p>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    {
                      role: 'Commander' as UserRole,
                      hint: 'Full Control + Approve Dispatch',
                      demoPass: 'CMD-ISRO-2026',
                    },
                    {
                      role: 'Analyst' as UserRole,
                      hint: 'Ingest + Agents + Export (No Approve)',
                      demoPass: 'ANL-NRSC-2026',
                    },
                    {
                      role: 'Field_Responder' as UserRole,
                      hint: 'View + Ack Dispatches Only',
                      demoPass: 'NDRF-8BN-2026',
                    },
                    {
                      role: 'Viewer' as UserRole,
                      hint: 'Read-Only EOC Observer',
                      demoPass: 'OBS-SDMA-2026',
                    },
                  ]
                ).map((item) => (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => {
                      setAuthRoleCandidate(item.role);
                      setAuthPasscode(item.demoPass);
                      setAuthError(null);
                    }}
                    className={`rounded-lg border p-2 text-left transition ${
                      authRoleCandidate === item.role
                        ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                        : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="font-bold">{item.role}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{item.hint}</div>
                    <div className="text-[10px] font-mono text-cyan-300 mt-1">
                      Demo Key: {item.demoPass}
                    </div>
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Operator Passcode for <strong>{authRoleCandidate}</strong>
                </label>
                <input
                  type="password"
                  value={authPasscode}
                  onChange={(e) => setAuthPasscode(e.target.value)}
                  placeholder="Enter role passcode (or click card to auto-fill demo key)"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              {authError && (
                <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-2 text-[11px] text-red-200">
                  {authError}
                </div>
              )}

              <button
                type="button"
                onClick={() => void switchRole(authRoleCandidate, authPasscode)}
                className="w-full rounded-lg bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition"
              >
                Verify Credentials &amp; Issue JWT
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
