'use client';

import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  MapPin,
  Search,
  Video,
  Waves,
  X,
} from 'lucide-react';
import { PlaceSuggestion, searchLocalPlaces } from '@/lib/geo/places';
import {
  FloodObservationType,
  FloodSeverityLevel,
  MissionStateSnapshot,
} from '@/types/aegis';

interface ReportFloodModalProps {
  isOpen: boolean;
  csrfToken: string;
  initialLat: number;
  initialLon: number;
  initialLocationName: string;
  onClose: () => void;
  onRequestPickOnMap: () => void;
  onReportSubmitted: (params: {
    mission: MissionStateSnapshot;
    auditLog: unknown[];
    auditIntegrity: unknown;
    media?: {
      url: string;
      kind: 'mp4' | 'webm' | 'png' | 'jpeg' | 'tiff';
      filename: string;
    };
  }) => void;
}

const SEVERITY_OPTIONS: {
  id: FloodSeverityLevel;
  dotColor: string;
  label: string;
  style: string;
}[] = [
  { id: 'low', dotColor: 'bg-emerald-500', label: 'Low', style: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
  { id: 'moderate', dotColor: 'bg-amber-500', label: 'Moderate', style: 'border-amber-300 bg-amber-50 text-amber-800' },
  { id: 'severe', dotColor: 'bg-orange-500', label: 'Severe', style: 'border-orange-300 bg-orange-50 text-orange-800' },
  { id: 'critical', dotColor: 'bg-red-600', label: 'Critical', style: 'border-red-300 bg-red-50 text-red-800' },
];

const OBSERVATION_OPTIONS: { id: FloodObservationType; label: string }[] = [
  { id: 'roads_flooded', label: 'Roads flooded' },
  { id: 'buildings_damaged', label: 'Houses/buildings damaged' },
  { id: 'people_trapped', label: 'People trapped' },
  { id: 'vehicles_stuck', label: 'Vehicles stuck' },
  { id: 'water_in_houses', label: 'Water entered houses' },
  { id: 'other', label: 'Other' },
];

export default function ReportFloodModal({
  isOpen,
  csrfToken,
  initialLat,
  initialLon,
  initialLocationName,
  onClose,
  onRequestPickOnMap,
  onReportSubmitted,
}: ReportFloodModalProps) {
  const [searchText, setSearchText] = useState<string>('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);

  const [lat, setLat] = useState<number>(initialLat);
  const [lon, setLon] = useState<number>(initialLon);
  const [locationName, setLocationName] = useState<string>(initialLocationName);
  const [severity, setSeverity] = useState<FloodSeverityLevel>('severe');
  const [observations, setObservations] = useState<FloodObservationType[]>([
    'roads_flooded',
  ]);
  const [description, setDescription] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Progress steps state after submitting
  const [stage, setStage] = useState<'form' | 'progress' | 'complete'>('form');
  const [progressStep, setProgressStep] = useState<number>(0);

  // Sync picked location from map
  useEffect(() => {
    setLat(initialLat);
    setLon(initialLon);
    setLocationName(initialLocationName);
  }, [initialLat, initialLon, initialLocationName]);

  useEffect(() => {
    if (!searchText.trim()) {
      setSuggestions([]);
      return;
    }
    setSuggestions(searchLocalPlaces(searchText));
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(searchText.trim())}`);
        if (res.ok) {
          const data = (await res.json()) as { results?: PlaceSuggestion[] };
          if (data.results) setSuggestions(data.results);
        }
      } catch {
        // Use local gazetteer
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchText]);

  if (!isOpen) return null;

  const toggleObservation = (obs: FloodObservationType) => {
    setObservations((prev) =>
      prev.includes(obs) ? prev.filter((item) => item !== obs) : [...prev, obs]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStage('progress');
    setProgressStep(1);

    // Step progression animation while running real backend AI pipeline
    const stepTimer = setInterval(() => {
      setProgressStep((s) => (s < 5 ? s + 1 : s));
    }, 320);

    try {
      const form = new FormData();
      form.append('lat', String(lat));
      form.append('lon', String(lon));
      form.append('locationName', locationName);
      form.append('severity', severity);
      form.append('observations', JSON.stringify(observations));
      form.append('description', description);
      if (selectedFile) {
        form.append('file', selectedFile);
      }

      const res = await fetch('/api/flood-report', {
        method: 'POST',
        headers: {
          'x-csrf-token': csrfToken,
        },
        body: form,
      });

      const data = await res.json();
      clearInterval(stepTimer);

      if (!res.ok) {
        setStage('form');
        setErrorMsg(data.error || 'Could not submit flood report.');
        return;
      }

      setProgressStep(6);
      await new Promise((r) => setTimeout(r, 350));
      setStage('complete');

      let mediaPayload:
        | { url: string; kind: 'mp4' | 'webm' | 'png' | 'jpeg' | 'tiff'; filename: string }
        | undefined;
      if (
        selectedFile &&
        (data.mediaKind === 'mp4' ||
          data.mediaKind === 'webm' ||
          data.mediaKind === 'png' ||
          data.mediaKind === 'jpeg')
      ) {
        mediaPayload = {
          url: URL.createObjectURL(selectedFile),
          kind: data.mediaKind,
          filename: data.mediaFilename ?? selectedFile.name,
        };
      }

      onReportSubmitted({
        mission: data.mission,
        auditLog: data.auditLog ?? [],
        auditIntegrity: data.auditIntegrity,
        media: mediaPayload,
      });
    } catch (err) {
      clearInterval(stepTimer);
      setStage('form');
      setErrorMsg(err instanceof Error ? err.message : 'Network error submitting report.');
    }
  };

  const resetAndClose = () => {
    setStage('form');
    setProgressStep(0);
    setErrorMsg(null);
    onClose();
  };

  const progressLabels = [
    'Location identified',
    'Data uploaded',
    'Checking the affected area...',
    'Assessing damage...',
    'Finding blocked roads...',
    'Finding nearby help...',
  ];

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 overflow-hidden">
        {/* Clean Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Waves className="h-5 w-5 text-blue-600" />
            <span>Report a Flood</span>
          </h2>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close"
            className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {stage === 'form' && (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="p-5 space-y-4 max-h-[82vh] overflow-y-auto text-sm"
          >
            {/* Where is the flood? */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                Where is the flood?
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 py-2 focus-within:border-blue-500">
                    <Search className="h-4 w-4 text-slate-400 mr-2 shrink-0" />
                    <input
                      type="text"
                      value={searchText}
                      onFocus={() => setShowSuggestions(true)}
                      onChange={(e) => {
                        setSearchText(e.target.value);
                        setShowSuggestions(true);
                      }}
                      placeholder="Search location (e.g. Chennai, Marina Beach, Puri)"
                      className="w-full text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
                    />
                  </div>
                  {showSuggestions && suggestions.length > 0 && (
                    <div className="absolute left-0 right-0 mt-1 z-20 max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg py-1">
                      {suggestions.map((place) => (
                        <button
                          key={place.id}
                          type="button"
                          onClick={() => {
                            setLat(place.lat);
                            setLon(place.lon);
                            setLocationName(place.displayName);
                            setSearchText(place.displayName);
                            setShowSuggestions(false);
                          }}
                          className="w-full px-3 py-2 text-left text-xs hover:bg-slate-100 flex items-center gap-2"
                        >
                          <MapPin className="h-3.5 w-3.5 text-red-500 shrink-0" />
                          <span className="truncate font-medium text-slate-800">
                            {place.displayName}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onRequestPickOnMap}
                  className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 shrink-0 cursor-pointer"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Pick on Map
                </button>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 space-y-0.5">
                <div>
                  <span className="font-semibold text-slate-900">Location:</span> {locationName}
                </div>
                <div className="text-[11px] text-slate-500">
                  <span className="font-semibold text-slate-700">Coordinates:</span>{' '}
                  {lat.toFixed(4)}, {lon.toFixed(4)}
                </div>
              </div>
            </div>

            {/* How serious is the flood? */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                How serious is the flood?
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SEVERITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSeverity(opt.id)}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                      severity === opt.id
                        ? `${opt.style} ring-2 ring-blue-500`
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>
                      <span className={`inline-block h-2.5 w-2.5 rounded-full ${opt.dotColor}`} />
                    </span>
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* What are you seeing? */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                What are you seeing?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {OBSERVATION_OPTIONS.map((obs) => {
                  const checked = observations.includes(obs.id);
                  return (
                    <label
                      key={obs.id}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition ${
                        checked
                          ? 'border-blue-400 bg-blue-50 text-blue-900 font-medium'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleObservation(obs.id)}
                        className="h-3.5 w-3.5 accent-blue-600 rounded"
                      />
                      <span>{obs.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Add a photo or video */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                Add a photo or video (optional)
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-2 py-2.5 text-center text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <Camera className="h-4 w-4 text-blue-600 mb-1" />
                  <span>Add Photo</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>

                <label className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-2 py-2.5 text-center text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <Video className="h-4 w-4 text-blue-600 mb-1" />
                  <span>Add Video</span>
                  <input
                    type="file"
                    accept=".mp4,.webm"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>

                <label className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-2 py-2.5 text-center text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <FileText className="h-4 w-4 text-blue-600 mb-1" />
                  <span>Add Data File</span>
                  <input
                    type="file"
                    accept=".geojson,.json,.csv"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>
              </div>
              {selectedFile && (
                <div className="flex items-center justify-between rounded-lg bg-blue-50 px-3 py-1.5 text-xs text-blue-800 border border-blue-200">
                  <span className="truncate">Attached: {selectedFile.name}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    className="ml-2 text-blue-600 hover:underline text-[11px]"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            {/* Additional information */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800">
                Additional information
              </label>
              <textarea
                rows={3}
                maxLength={400}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell us what is happening"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
              />
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-md hover:bg-blue-700 transition cursor-pointer"
            >
              Submit Flood Report
            </button>
          </form>
        )}

        {(stage === 'progress' || stage === 'complete') && (
          <div className="p-6 space-y-4">
            <div className="text-center">
              <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                {stage === 'complete' ? (
                  <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                ) : (
                  <Waves className="h-6 w-6 text-blue-600" />
                )}
              </div>
              <h3 className="text-base font-bold text-slate-900">
                {stage === 'complete' ? 'Flood Analysis Complete' : 'Flood report received'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{locationName}</p>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              {progressLabels.map((label, idx) => {
                const done = stage === 'complete' || progressStep > idx;
                return (
                  <div key={label} className="flex items-center gap-2.5 text-xs">
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Loader2 className="h-4 w-4 text-blue-600 animate-spin shrink-0" />
                    )}
                    <span className={done ? 'text-slate-800 font-medium' : 'text-slate-500'}>
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>

            {stage === 'complete' && (
              <button
                type="button"
                onClick={resetAndClose}
                className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700 transition cursor-pointer"
              >
                Show Flood on Map
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
