import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  CloudLightning,
  Compass,
  Layers,
  Radar,
  Route,
  Tag,
} from 'lucide-react';
import {
  PHILIPPINES_ARCHIPELAGO_GEOJSON,
  TYPHOON_TRACK_COORDS,
} from '@shared/theaterData';
import type {
  Airfield,
  FlightPlan,
  Mv250Aircraft,
  TheaterSnapshot,
} from '@shared/types';

export type SelectedEntity =
  | { kind: 'aircraft'; id: string }
  | { kind: 'airfield'; id: string }
  | { kind: 'mission'; id: string }
  | { kind: 'flightplan'; id: string }
  | null;

interface TheaterMapProps {
  snapshot: TheaterSnapshot;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  focusCoords?: { lat: number; lon: number; zoom?: number; seq: number } | null;
}

const NM_TO_METERS = 1852;

function aircraftColor(ac: Mv250Aircraft): string {
  if (ac.status === 'EMERGENCY') return '#ef4444';
  if (ac.status === 'IN_FLIGHT') {
    return ac.activeLeg === 'TO_PICKUP' ? '#f59e0b' : '#38bdf8';
  }
  if (ac.status === 'LOADING' || ac.status === 'UNLOADING') return '#a78bfa';
  if (ac.status === 'READY') return '#22c55e';
  return '#64748b';
}

function buildAircraftIcon(ac: Mv250Aircraft, isSelected: boolean, showLabel: boolean): L.DivIcon {
  const color = aircraftColor(ac);
  const size = isSelected ? 30 : 22;
  const ring = isSelected
    ? `<circle cx="15" cy="15" r="13.5" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-dasharray="3 2"/>`
    : ac.status === 'EMERGENCY'
    ? `<circle cx="15" cy="15" r="13" fill="rgba(239,68,68,0.22)" stroke="#ef4444" stroke-width="1.5"/>`
    : '';

  const labelHtml =
    showLabel || isSelected || ac.status === 'EMERGENCY'
      ? `<span style="position:absolute;left:22px;top:-2px;padding:1px 4px;border-radius:3px;background:rgba(9,13,18,0.88);border:1px solid ${color};color:#e8eef6;font:600 9.5px 'JetBrains Mono',monospace;white-space:nowrap;pointer-events:none;">${ac.callsign}</span>`
      : '';

  // Stylized MV250 hybrid VTOL quad-lift + fixed wing + pusher icon rotated by heading
  return L.divIcon({
    className: 'uav-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="position:relative;width:${size}px;height:${size}px;">
      <svg width="${size}" height="${size}" viewBox="0 0 30 30" style="transform:rotate(${ac.headingDeg}deg);filter:drop-shadow(0 0 4px rgba(0,0,0,0.9));">
        ${ring}
        <path d="M15 4 L17 12 L26 15 L26 17.5 L17 16.5 L16.6 23 L20 25 L20 26.8 L15 25.4 L10 26.8 L10 25 L13.4 23 L13 16.5 L4 17.5 L4 15 L13 12 Z" fill="${color}" stroke="#081018" stroke-width="1.1"/>
        <circle cx="9.5" cy="12" r="1.6" fill="#e8eef6"/>
        <circle cx="20.5" cy="12" r="1.6" fill="#e8eef6"/>
      </svg>
      ${labelHtml}
    </div>`,
  });
}

function buildAirfieldIcon(af: Airfield, isSelected: boolean): L.DivIcon {
  let fill = '#22c55e';
  let shape = 'rect';
  if (af.role === 'SOUTHERN_SUPPLY_HUB') {
    fill = '#22c55e';
    shape = 'rect';
  } else if (af.role === 'STAGING_HUB') {
    fill = '#38bdf8';
    shape = 'diamond';
  } else if (af.role === 'DISASTER_RELIEF_AIRFIELD') {
    fill = af.typhoonDamageLevel === 'CATASTROPHIC' ? '#ef4444' : '#f59e0b';
    shape = 'circle';
  } else {
    fill = '#ef4444';
    shape = 'triangle';
  }

  const svgShape =
    shape === 'rect'
      ? `<rect x="4" y="4" width="12" height="12" rx="2" fill="${fill}" stroke="#081018" stroke-width="1.5"/>`
      : shape === 'diamond'
      ? `<polygon points="10,2 18,10 10,18 2,10" fill="${fill}" stroke="#081018" stroke-width="1.5"/>`
      : shape === 'triangle'
      ? `<polygon points="10,2 18,17 2,17" fill="${fill}" stroke="#081018" stroke-width="1.5"/>`
      : `<circle cx="10" cy="10" r="6.5" fill="${fill}" stroke="#081018" stroke-width="1.5"/>`;

  const selRing = isSelected
    ? `<circle cx="10" cy="10" r="9.2" fill="none" stroke="#ffffff" stroke-width="1.5"/>`
    : '';

  return L.divIcon({
    className: 'af-marker',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    html: `<div style="position:relative;width:20px;height:20px;">
      <svg width="20" height="20" viewBox="0 0 20 20">${svgShape}${selRing}</svg>
      <span style="position:absolute;left:18px;top:1px;padding:1px 4px;border-radius:3px;background:rgba(10,16,24,0.86);border:1px solid rgba(148,163,184,0.35);color:#cbd5e1;font:600 9.5px 'JetBrains Mono',monospace;white-space:nowrap;pointer-events:none;">${af.airfieldId}</span>
    </div>`,
  });
}

export function TheaterMap({
  snapshot,
  selected,
  onSelect,
  focusCoords,
}: TheaterMapProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<{
    weather: L.LayerGroup;
    routes: L.LayerGroup;
    rangeRings: L.LayerGroup;
    airfields: L.LayerGroup;
    aircraft: L.LayerGroup;
  } | null>(null);
  const aircraftMarkersRef = useRef<Map<string, L.Marker>>(new Map());

  const [showRoutes, setShowRoutes] = useState(true);
  const [showWeather, setShowWeather] = useState(true);
  const [showRangeRings, setShowRangeRings] = useState(true);
  const [showLabels, setShowLabels] = useState(false);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [14.65, 121.45],
      zoom: 6,
      minZoom: 5,
      maxZoom: 13,
      zoomControl: false,
      preferCanvas: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // Keyless ESRI World Dark Gray Base basemap (gracefully falls back to our GeoJSON archipelago when offline)
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 16,
        opacity: 0.78,
        attribution: '&copy; Esri, HERE, Garmin',
      }
    ).addTo(map);

    // Offline-resilient GeoJSON Philippine Archipelago tactical coastline overlay
    L.geoJSON(PHILIPPINES_ARCHIPELAGO_GEOJSON as unknown as GeoJSON.GeoJsonObject, {
      style: {
        color: '#3b648f',
        weight: 1.3,
        fillColor: '#132032',
        fillOpacity: 0.35,
      },
    }).addTo(map);

    // Subtle tactical lat/lon graticule across Philippine theater
    const graticule = L.layerGroup().addTo(map);
    for (let lat = 8; lat <= 20; lat += 2) {
      L.polyline(
        [
          [lat, 116],
          [lat, 127],
        ],
        { color: '#1e2e42', weight: 0.6, dashArray: '3 6', interactive: false }
      ).addTo(graticule);
    }
    for (let lon = 118; lon <= 126; lon += 2) {
      L.polyline(
        [
          [8, lon],
          [20, lon],
        ],
        { color: '#1e2e42', weight: 0.6, dashArray: '3 6', interactive: false }
      ).addTo(graticule);
    }

    layersRef.current = {
      weather: L.layerGroup().addTo(map),
      rangeRings: L.layerGroup().addTo(map),
      routes: L.layerGroup().addTo(map),
      airfields: L.layerGroup().addTo(map),
      aircraft: L.layerGroup().addTo(map),
    };

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
      aircraftMarkersRef.current.clear();
    };
  }, []);

  // Pan/focus map when requested
  useEffect(() => {
    if (!focusCoords || !mapRef.current) return;
    mapRef.current.flyTo([focusCoords.lat, focusCoords.lon], focusCoords.zoom ?? 8, {
      duration: 0.7,
    });
  }, [focusCoords]);

  // Render weather hazards + Typhoon Amihan track
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;
    layers.weather.clearLayers();
    if (!showWeather) return;

    // Historical Typhoon Amihan track
    L.polyline(
      TYPHOON_TRACK_COORDS.map(([lat, lon]) => [lat, lon]),
      {
        color: '#ef4444',
        weight: 2.2,
        dashArray: '8 6',
        opacity: 0.72,
      }
    ).addTo(layers.weather);

    for (const [lat, lon, label] of TYPHOON_TRACK_COORDS) {
      L.circleMarker([lat, lon], {
        radius: 4,
        color: '#fca5a5',
        fillColor: '#ef4444',
        fillOpacity: 0.85,
        weight: 1,
      })
        .bindTooltip(`Typhoon AMIHAN: ${label}`, { className: 'tactical-tooltip' })
        .addTo(layers.weather);
    }

    for (const h of snapshot.weatherHazards) {
      if (!h.active) continue;
      const color =
        h.severity === 'EXTREME'
          ? '#ef4444'
          : h.severity === 'HIGH'
          ? '#f59e0b'
          : '#38bdf8';
      L.circle([h.centerLat, h.centerLon], {
        radius: h.radiusNm * NM_TO_METERS,
        color,
        weight: 1.4,
        dashArray: '5 5',
        fillColor: color,
        fillOpacity: h.severity === 'EXTREME' ? 0.19 : 0.12,
      })
        .bindTooltip(
          `<strong>${h.name}</strong><br/>Severity: ${h.severity} · Max Wind ${h.maxWindKts} kts · Ceiling ${h.ceilingFt} ft`,
          { className: 'tactical-tooltip' }
        )
        .addTo(layers.weather);
    }
  }, [snapshot.weatherHazards, showWeather]);

  // Render Airfields & LZs
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;
    layers.airfields.clearLayers();

    for (const af of snapshot.airfields) {
      const isSelected = selected?.kind === 'airfield' && selected.id === af.airfieldId;
      // Urgency demand halo for disaster relief sites
      if (af.cargoDemandLbs > 0) {
        L.circle([af.latitude, af.longitude], {
          radius: Math.min(28000, 9000 + af.cargoDemandLbs * 0.6),
          color: af.typhoonDamageLevel === 'CATASTROPHIC' ? '#ef4444' : '#f59e0b',
          weight: 1,
          fillColor: af.typhoonDamageLevel === 'CATASTROPHIC' ? '#ef4444' : '#f59e0b',
          fillOpacity: 0.12,
          interactive: false,
        }).addTo(layers.airfields);
      }

      const marker = L.marker([af.latitude, af.longitude], {
        icon: buildAirfieldIcon(af, isSelected),
        zIndexOffset: isSelected ? 400 : 120,
      });
      marker.bindTooltip(
        `<strong>${af.airfieldId} — ${af.name}</strong><br/>Role: ${af.role.replaceAll('_', ' ')}<br/>Demand: ${af.cargoDemandLbs.toLocaleString()} lb · Stock: ${af.cargoStockLbs.toLocaleString()} lb`,
        { className: 'tactical-tooltip' }
      );
      marker.on('click', () => onSelect({ kind: 'airfield', id: af.airfieldId }));
      marker.addTo(layers.airfields);
    }
  }, [snapshot.airfields, selected, onSelect]);

  // Render Flight Plan polylines & selected entity range rings
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;
    layers.routes.clearLayers();
    layers.rangeRings.clearLayers();

    // MV250 Tactical (250nm) & Intra-Theater (750nm) range rings centered on selected aircraft/airfield or Clark hub
    if (showRangeRings) {
      let centerLat = 15.1858;
      let centerLon = 120.5597;
      let centerLabel = 'RPLC Clark Hub';
      if (selected?.kind === 'aircraft') {
        const ac = snapshot.aircraft.find((a) => a.aircraftId === selected.id);
        if (ac) {
          centerLat = ac.latitude;
          centerLon = ac.longitude;
          centerLabel = ac.callsign;
        }
      } else if (selected?.kind === 'airfield') {
        const af = snapshot.airfields.find((a) => a.airfieldId === selected.id);
        if (af) {
          centerLat = af.latitude;
          centerLon = af.longitude;
          centerLabel = af.airfieldId;
        }
      }

      L.circle([centerLat, centerLon], {
        radius: 250 * NM_TO_METERS,
        color: '#38bdf8',
        weight: 1,
        dashArray: '4 6',
        fill: false,
        opacity: 0.45,
        interactive: false,
      })
        .bindTooltip(`${centerLabel}: 250 nm MV250 Tactical Range (2,000 lb)`, {
          className: 'tactical-tooltip',
        })
        .addTo(layers.rangeRings);

      L.circle([centerLat, centerLon], {
        radius: 750 * NM_TO_METERS,
        color: '#a78bfa',
        weight: 0.9,
        dashArray: '6 8',
        fill: false,
        opacity: 0.25,
        interactive: false,
      }).addTo(layers.rangeRings);
    }

    if (!showRoutes) return;

    const highlightedFpId =
      selected?.kind === 'flightplan'
        ? selected.id
        : selected?.kind === 'aircraft'
        ? snapshot.aircraft.find((a) => a.aircraftId === selected.id)?.activeFlightPlanId
        : selected?.kind === 'mission'
        ? snapshot.missions.find((m) => m.missionId === selected.id)?.flightPlanId
        : null;

    for (const fp of snapshot.flightPlans) {
      if (fp.approvalStatus === 'COMPLETED') continue;
      const isHighlighted = fp.flightPlanId === highlightedFpId;
      const color =
        fp.approvalStatus === 'DIVERTED'
          ? '#ef4444'
          : fp.routeType === 'WEATHER_AVOIDANCE_CORRIDOR'
          ? '#f59e0b'
          : fp.approvalStatus === 'ACTIVE'
          ? '#38bdf8'
          : '#64748b';

      const poly = L.polyline(
        fp.waypoints.map((w) => [w.lat, w.lon]),
        {
          color,
          weight: isHighlighted ? 3.2 : fp.approvalStatus === 'ACTIVE' ? 1.4 : 1.0,
          opacity: isHighlighted ? 0.95 : fp.approvalStatus === 'ACTIVE' ? 0.48 : 0.26,
          dashArray: fp.approvalStatus === 'ACTIVE' ? undefined : '5 5',
        }
      );
      poly.on('click', () => onSelect({ kind: 'flightplan', id: fp.flightPlanId }));
      poly.addTo(layers.routes);

      // Show waypoint markers for the highlighted flight plan
      if (isHighlighted) {
        for (const wp of fp.waypoints) {
          L.circleMarker([wp.lat, wp.lon], {
            radius: 4.5,
            color: '#ffffff',
            fillColor: wp.action === 'WEATHER_DEVIATION' ? '#f59e0b' : '#38bdf8',
            fillOpacity: 1,
            weight: 1.4,
          })
            .bindTooltip(
              `WP${wp.seq} ${wp.name} · ${wp.altitudeFt} ft · ${wp.speedKts} kts (${wp.action})`,
              { className: 'tactical-tooltip' }
            )
            .addTo(layers.routes);
        }
      }
    }
  }, [snapshot.flightPlans, snapshot.aircraft, snapshot.missions, snapshot.airfields, selected, showRoutes, showRangeRings, onSelect]);

  // Smoothly update all 50 BETA MV250 markers in place
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    const existing = aircraftMarkersRef.current;
    const seen = new Set<string>();

    for (const ac of snapshot.aircraft) {
      seen.add(ac.aircraftId);
      const isSelected = selected?.kind === 'aircraft' && selected.id === ac.aircraftId;
      const icon = buildAircraftIcon(ac, isSelected, showLabels);
      const tooltipHtml = `<strong>${ac.callsign} (${ac.aircraftId})</strong><br/>Status: ${ac.status} · Alt: ${ac.altitudeFt.toLocaleString()} ft · GS: ${ac.groundSpeedKts} kts<br/>Payload: ${ac.payloadLbs.toLocaleString()} lb (${ac.jmicLoaded} JMIC) · JP-8: ${Math.round(ac.fuelLbs)} lb`;

      const prev = existing.get(ac.aircraftId);
      if (prev) {
        prev.setLatLng([ac.latitude, ac.longitude]);
        prev.setIcon(icon);
        prev.setZIndexOffset(isSelected ? 900 : ac.status === 'EMERGENCY' ? 850 : ac.status === 'IN_FLIGHT' ? 500 : 150);
        prev.setTooltipContent(tooltipHtml);
      } else {
        const marker = L.marker([ac.latitude, ac.longitude], {
          icon,
          zIndexOffset: ac.status === 'IN_FLIGHT' ? 500 : 150,
        });
        marker.bindTooltip(tooltipHtml, { className: 'tactical-tooltip' });
        marker.on('click', () => onSelect({ kind: 'aircraft', id: ac.aircraftId }));
        marker.addTo(layers.aircraft);
        existing.set(ac.aircraftId, marker);
      }
    }

    for (const [id, marker] of existing.entries()) {
      if (!seen.has(id)) {
        layers.aircraft.removeLayer(marker);
        existing.delete(id);
      }
    }
  }, [snapshot.aircraft, selected, showLabels, onSelect]);

  return (
    <div className="map-wrapper">
      <div ref={mapElRef} style={{ width: '100%', height: '100%' }} />

      <div className="map-overlay-top-left" role="toolbar" aria-label="Map layer controls">
        <button
          type="button"
          className={`map-chip ${showRoutes ? 'active' : ''}`}
          onClick={() => setShowRoutes((v) => !v)}
        >
          <Route size={13} aria-hidden="true" />
          Flight Plans
        </button>
        <button
          type="button"
          className={`map-chip ${showWeather ? 'active' : ''}`}
          onClick={() => setShowWeather((v) => !v)}
        >
          <CloudLightning size={13} aria-hidden="true" />
          Typhoon WX
        </button>
        <button
          type="button"
          className={`map-chip ${showRangeRings ? 'active' : ''}`}
          onClick={() => setShowRangeRings((v) => !v)}
        >
          <Radar size={13} aria-hidden="true" />
          MV250 Range (250/750nm)
        </button>
        <button
          type="button"
          className={`map-chip ${showLabels ? 'active' : ''}`}
          onClick={() => setShowLabels((v) => !v)}
        >
          <Tag size={13} aria-hidden="true" />
          All Callsigns
        </button>
        <button
          type="button"
          className="map-chip"
          onClick={() => mapRef.current?.flyTo([16.5, 121.2], 7, { duration: 0.6 })}
        >
          <Compass size={13} aria-hidden="true" />
          Focus Luzon
        </button>
        <button
          type="button"
          className="map-chip"
          onClick={() => mapRef.current?.flyTo([13.8, 121.6], 6, { duration: 0.6 })}
        >
          <Layers size={13} aria-hidden="true" />
          Full Theater
        </button>
      </div>

      <div className="map-legend" aria-label="Map Symbology Legend">
        <span className="legend-item">
          <span className="legend-dot" style={{ background: '#38bdf8' }} />
          MV250 Cargo Transit
        </span>
        <span className="legend-item">
          <span className="legend-dot" style={{ background: '#f59e0b' }} />
          En Route Pickup / WX Dev
        </span>
        <span className="legend-item">
          <span className="legend-dot" style={{ background: '#22c55e' }} />
          Supply Hub / Ready UAV
        </span>
        <span className="legend-item">
          <span className="legend-dot" style={{ background: '#ef4444' }} />
          Disaster LZ / FLASH Alert
        </span>
      </div>
    </div>
  );
}
