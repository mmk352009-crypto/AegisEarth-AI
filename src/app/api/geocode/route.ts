import { NextRequest, NextResponse } from 'next/server';
import {
  findNearestLocalPlaceName,
  PlaceSuggestion,
  searchLocalPlaces,
} from '@/lib/geo/places';
import { clampCoordinates } from '@/lib/georef/engine';
import { withApiGuard } from '@/lib/security/apiGuard';
import { sanitizeAgentInput } from '@/lib/security/aiGuardrails';

function inferZoomFromNominatim(addresstype?: string, type?: string): {
  zoom: number;
  placeType: PlaceSuggestion['placeType'];
} {
  const key = (addresstype || type || '').toLowerCase();
  if (key === 'state' || key === 'country') return { zoom: 7, placeType: 'state' };
  if (key === 'state_district' || key === 'county' || key === 'district')
    return { zoom: 10, placeType: 'district' };
  if (key === 'city' || key === 'town' || key === 'municipality')
    return { zoom: 13, placeType: 'city' };
  if (key === 'suburb' || key === 'neighbourhood' || key === 'village' || key === 'quarter')
    return { zoom: 15, placeType: 'locality' };
  if (key === 'road' || key === 'residential' || key === 'highway' || key === 'street')
    return { zoom: 16, placeType: 'street' };
  return { zoom: 14, placeType: 'locality' };
}

export async function GET(req: NextRequest) {
  return withApiGuard(
    req,
    {
      requireAuth: false,
      requireCsrf: false,
      rateLimitPerMin: 60,
      resourceName: '/api/geocode',
    },
    async () => {
      const latParam = req.nextUrl.searchParams.get('lat');
      const lonParam = req.nextUrl.searchParams.get('lon');

      if (latParam !== null && lonParam !== null) {
        const rawLat = Number(latParam);
        const rawLon = Number(lonParam);
        if (!Number.isFinite(rawLat) || !Number.isFinite(rawLon)) {
          return NextResponse.json({ error: 'Invalid coordinates.' }, { status: 400 });
        }
        const safe = clampCoordinates(rawLat, rawLon);
        let displayName = findNearestLocalPlaceName(safe.lat, safe.lon);

        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 1800);
          const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${safe.lat}&lon=${safe.lon}`;
          const res = await fetch(url, {
            signal: controller.signal,
            headers: { 'User-Agent': 'AegisEarthAI-DisasterMap/1.0' },
          });
          clearTimeout(timer);
          if (res.ok) {
            const data = (await res.json()) as { display_name?: string };
            if (data.display_name) {
              const parts = data.display_name
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
              displayName = sanitizeAgentInput(parts.slice(0, 4).join(', '), 130).sanitizedText;
            }
          }
        } catch {
          // Graceful offline fallback
        }

        return NextResponse.json({
          lat: safe.lat,
          lon: safe.lon,
          displayName,
        });
      }

      const rawQ = req.nextUrl.searchParams.get('q') ?? '';
      const q = sanitizeAgentInput(rawQ, 120).sanitizedText;
      const localMatches = searchLocalPlaces(q);

      if (q.length < 2) {
        return NextResponse.json({ results: localMatches });
      }

      const merged: PlaceSuggestion[] = [...localMatches];
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2200);
        // Prefer India results first unless query explicitly targets global city
        const isGlobal = /(new york|london|tokyo|paris|sydney|singapore|dubai|usa|uk|japan)/i.test(q);
        const countryFilter = isGlobal ? '' : '&countrycodes=in';
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6${countryFilter}&q=${encodeURIComponent(
          q
        )}`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { 'User-Agent': 'AegisEarthAI-DisasterMap/1.0' },
        });
        clearTimeout(timer);
        if (res.ok) {
          const items = (await res.json()) as Array<{
            place_id?: number;
            display_name?: string;
            lat?: string;
            lon?: string;
            addresstype?: string;
            type?: string;
          }>;
          for (const item of items) {
            const lat = Number(item.lat);
            const lon = Number(item.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
            const safe = clampCoordinates(lat, lon);
            const label = sanitizeAgentInput(item.display_name ?? q, 130).sanitizedText;
            const shortName = label.split(',')[0]?.trim() || label;
            const { zoom, placeType } = inferZoomFromNominatim(
              item.addresstype,
              item.type
            );
            const alreadyNear = merged.some(
              (m) =>
                m.name.toLowerCase() === shortName.toLowerCase() &&
                Math.abs(m.lat - safe.lat) < 0.08 &&
                Math.abs(m.lon - safe.lon) < 0.08
            );
            if (!alreadyNear) {
              merged.push({
                id: `osm-${item.place_id ?? merged.length}`,
                name: shortName,
                displayName: label,
                lat: safe.lat,
                lon: safe.lon,
                zoom,
                placeType,
                country: label.split(',').pop()?.trim() || 'India',
              });
            }
          }
        }
      } catch {
        // Offline / timeout cleanly returns local matches
      }

      return NextResponse.json({ results: merged.slice(0, 10) });
    }
  );
}
