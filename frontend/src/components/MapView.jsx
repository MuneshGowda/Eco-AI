import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  Polyline,
  Marker,
  ScaleControl,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { Layers, Compass, LocateFixed, Maximize2, Minimize2, Navigation } from "lucide-react";
import { RISK_COLORS } from "../services/pollutionService.js";
import { compass, distanceKm, movePoint, normalizeLng } from "../services/predictionEngine.js";

const BASE_LAYERS = {
  satellite: {
    label: "Satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
    maxZoom: 18,
  },
  ocean: {
    label: "Ocean Depth",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}",
    refUrl: "https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Reference/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; GEBCO, NOAA, National Geographic",
    maxZoom: 13,
  },
  street: {
    label: "Street (OSM)",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19,
  },
  atlas: {
    label: "Clean Atlas",
    url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    maxZoom: 19,
  },
};

const endIcon = L.divIcon({
  className: "",
  html: '<div style="width:18px;height:18px;border-radius:50%;background:#7FD6C2;border:3px solid #06202B;box-shadow:0 0 10px rgba(127,214,194,0.8)"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const pinIcon = L.divIcon({
  className: "",
  html: '<div style="width:16px;height:16px;border-radius:50%;background:#F2994A;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.45)"></div>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

function FitPath({ path }) {
  const map = useMap();
  useEffect(() => {
    if (path?.length > 1) {
      map.fitBounds(path.map((p) => [p.lat, p.lng]), { padding: [55, 55], maxZoom: 6 });
    }
  }, [path, map]);
  return null;
}

function FlyTo({ target, zoom = 5 }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    const lat = target.lat ?? target.latitude;
    const lng = target.lng ?? target.longitude;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.flyTo([lat, lng], Math.max(map.getZoom(), target.zoom ?? zoom), { duration: 0.9 });
    }
  }, [target, zoom, map]);
  return null;
}

function InvalidateOnResize({ trigger }) {
  const map = useMap();
  useEffect(() => {
    const timer = setTimeout(() => map.invalidateSize(), 150);
    return () => clearTimeout(timer);
  }, [trigger, map]);
  return null;
}

function MapInteraction({ onHover, onMapClick }) {
  const map = useMapEvents({
    mousemove(e) {
      onHover({ lat: e.latlng.lat, lng: normalizeLng(e.latlng.lng), zoom: map.getZoom() });
    },
    zoomend() {
      onHover((prev) => ({ ...prev, zoom: map.getZoom() }));
    },
    click(e) {
      onMapClick?.({ lat: Number(e.latlng.lat.toFixed(4)), lng: Number(normalizeLng(e.latlng.lng).toFixed(4)) });
    },
  });
  return null;
}

function MapActionController({ points, onUserLocation }) {
  const map = useMap();

  const fitAll = () => {
    if (!points?.length) {
      map.setView([18, 30], 2);
      return;
    }
    const bounds = L.latLngBounds(points.map((p) => [p.latitude, p.longitude]));
    map.fitBounds(bounds, { padding: [30, 30], maxZoom: 4 });
  };

  const locateMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        map.flyTo([coords.lat, coords.lng], 6, { duration: 1 });
        onUserLocation?.(coords);
      },
      () => {},
      { enableHighAccuracy: false, timeout: 6000 }
    );
  };

  return (
    <div className="leaflet-bottom leaflet-right mb-6 mr-2 flex flex-col gap-1.5" style={{ pointerEvents: "auto" }}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          fitAll();
        }}
        title="Fit all pollution sites"
        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/95 text-abyss shadow-md ring-1 ring-abyss/10 hover:bg-tide-100"
      >
        <Navigation size={15} />
      </button>
      {typeof navigator !== "undefined" && navigator.geolocation && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            locateMe();
          }}
          title="Center on my location"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/95 text-abyss shadow-md ring-1 ring-abyss/10 hover:bg-tide-100"
        >
          <LocateFixed size={15} />
        </button>
      )}
    </div>
  );
}

export default function MapView({
  points = [],
  selected,
  onSelect,
  path,
  flyTarget,
  autoFly = true,
  defaultLayer = "satellite",
  allowInspect = true,
  className = "h-[420px]",
}) {
  const navigate = useNavigate();
  const [layer, setLayer] = useState(defaultLayer);
  const [seamarks, setSeamarks] = useState(false);
  const [vectors, setVectors] = useState(false);
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [cursor, setCursor] = useState({ lat: 18, lng: 30, zoom: 2 });
  const [inspected, setInspected] = useState(null);

  const activeBase = BASE_LAYERS[layer] ?? BASE_LAYERS.satellite;
  const lineColor = layer === "satellite" ? "#7FD6C2" : "#06202B";

  const vectorLines = useMemo(() => {
    if (!vectors) return [];
    return points.map((p) => {
      const distKm = Math.max(80, (p.current_speed ?? 0.3) * 350);
      const end = movePoint(p.latitude, p.longitude, p.current_direction ?? 0, distKm);
      return { id: p.id, coords: [[p.latitude, p.longitude], [end.lat, end.lng]] };
    });
  }, [vectors, points]);

  const nearestToInspected = useMemo(() => {
    if (!inspected || !points.length) return null;
    let best = null;
    let bestDist = Infinity;
    for (const p of points) {
      const d = distanceKm(inspected.lat, inspected.lng, p.latitude, p.longitude);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best ? { site: best, km: Math.round(bestDist) } : null;
  }, [inspected, points]);

  const effectiveFlyTarget = flyTarget ?? (autoFly ? selected : null);

  return (
    <div className={expanded ? "fixed inset-4 z-[1200] rounded-2xl bg-white p-2 shadow-2xl ring-1 ring-abyss/15" : "relative"}>
      <MapContainer
        center={[18, 30]}
        zoom={2}
        minZoom={2}
        worldCopyJump
        scrollWheelZoom
        className={`w-full ${expanded ? "h-full" : className}`}
      >
        <TileLayer key={layer} attribution={activeBase.attribution} url={activeBase.url} maxZoom={activeBase.maxZoom} />
        {activeBase.refUrl && <TileLayer url={activeBase.refUrl} maxZoom={activeBase.maxZoom} />}
        {seamarks && (
          <TileLayer
            attribution="Seamarks &copy; OpenSeaMap"
            url="https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png"
            maxZoom={18}
          />
        )}

        <ScaleControl position="bottomleft" imperial={false} />
        <InvalidateOnResize trigger={expanded} />
        <MapInteraction
          onHover={setCursor}
          onMapClick={(coords) => {
            if (allowInspect) setInspected(coords);
          }}
        />
        <MapActionController points={points} onUserLocation={(coords) => setInspected(coords)} />

        {vectorLines.map((v) => (
          <Polyline
            key={`vec-${v.id}`}
            positions={v.coords}
            pathOptions={{ color: layer === "satellite" ? "#7FD6C2" : "#0E7C86", weight: 2, opacity: 0.75 }}
          />
        ))}

        {points.map((p) => (
          <CircleMarker
            key={p.id}
            center={[p.latitude, p.longitude]}
            radius={5 + p.concentration / 110}
            pathOptions={{
              color: RISK_COLORS[p.risk_level],
              fillColor: RISK_COLORS[p.risk_level],
              fillOpacity: selected?.id === p.id ? 0.92 : 0.55,
              weight: selected?.id === p.id ? 3 : 1.5,
            }}
            eventHandlers={{
              click: (e) => {
                L.DomEvent.stopPropagation(e);
                setInspected(null);
                onSelect?.(p);
              },
            }}
          >
            <Popup>
              <p className="font-display text-base font-bold">{p.name}</p>
              <p className="text-xs text-gray-600">
                {p.ocean} · {p.risk_level} risk
              </p>
              <p className="mt-1 text-sm font-medium">{p.concentration} particles/m³</p>
              <p className="text-xs text-gray-600">
                Current: {p.current_speed} m/s towards {compass(p.current_direction)} ({p.current_direction}°)
              </p>
              <button
                type="button"
                onClick={() => navigate(`/prediction?siteId=${p.id}`)}
                className="mt-2 rounded-lg bg-[#0E7C86] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0B646C]"
              >
                Predict drift from site
              </button>
            </Popup>
          </CircleMarker>
        ))}

        {inspected && (
          <Marker position={[inspected.lat, inspected.lng]} icon={pinIcon}>
            <Popup eventHandlers={{ remove: () => setInspected(null) }}>
              <p className="font-display text-sm font-bold">Custom Ocean Point</p>
              <p className="text-xs text-gray-600">
                {inspected.lat.toFixed(3)}°, {inspected.lng.toFixed(3)}°
              </p>
              {nearestToInspected && (
                <p className="mt-1 text-xs text-gray-700">
                  Nearest site: <b>{nearestToInspected.site.name}</b> ({nearestToInspected.km.toLocaleString()} km)
                </p>
              )}
              <button
                type="button"
                onClick={() => navigate(`/prediction?lat=${inspected.lat}&lng=${inspected.lng}`)}
                className="mt-2 rounded-lg bg-[#0E7C86] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0B646C]"
              >
                Predict drift from here
              </button>
            </Popup>
          </Marker>
        )}

        {path && (
          <>
            <Polyline
              positions={path.map((p) => [p.lat, p.lng])}
              pathOptions={{ color: lineColor, weight: 3.5, dashArray: "8 8" }}
            />
            {path
              .filter((p) => p.day > 0 && p.day < path.length - 1 && p.day % 10 === 0)
              .map((wp) => (
                <CircleMarker
                  key={`day-${wp.day}`}
                  center={[wp.lat, wp.lng]}
                  radius={4}
                  pathOptions={{ color: "#FFFFFF", fillColor: "#F2994A", fillOpacity: 0.95, weight: 1.5 }}
                >
                  <Popup>
                    Day {wp.day}: {wp.lat.toFixed(2)}°, {(wp.wrappedLng ?? wp.lng).toFixed(2)}° ({wp.confidence}% confidence)
                  </Popup>
                </CircleMarker>
              ))}
            <Marker position={[path[path.length - 1].lat, path[path.length - 1].lng]} icon={endIcon}>
              <Popup>
                Predicted position after {path.length - 1} days ({path[path.length - 1].lat.toFixed(2)}°,{" "}
                {(path[path.length - 1].wrappedLng ?? path[path.length - 1].lng).toFixed(2)}°)
              </Popup>
            </Marker>
            <FitPath path={path} />
          </>
        )}

        {!path && effectiveFlyTarget && <FlyTo target={effectiveFlyTarget} />}
      </MapContainer>

      {/* Top-right Layer & Expand Controls */}
      <div className="absolute right-3 top-3 z-[500] flex items-start gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => setLayerMenuOpen((o) => !o)}
            className="flex items-center gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-medium text-abyss shadow-md ring-1 ring-abyss/10 backdrop-blur hover:bg-tide-100"
          >
            <Layers size={14} className="text-tide" />
            {activeBase.label}
          </button>
          {layerMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-white p-2 text-xs shadow-xl ring-1 ring-abyss/10">
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-abyss/50">Base Map</p>
              {Object.entries(BASE_LAYERS).map(([key, cfg]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setLayer(key);
                    setLayerMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left ${
                    layer === key ? "bg-tide-100 font-semibold text-tide-600" : "text-abyss hover:bg-mist"
                  }`}
                >
                  {cfg.label}
                </button>
              ))}
              <hr className="my-1.5 border-abyss/10" />
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-abyss/50">Overlays</p>
              <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 hover:bg-mist">
                <span>Nautical marks</span>
                <input type="checkbox" checked={seamarks} onChange={(e) => setSeamarks(e.target.checked)} className="accent-tide" />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 hover:bg-mist">
                <span className="flex items-center gap-1">
                  <Compass size={12} className="text-tide" /> Current vectors
                </span>
                <input type="checkbox" checked={vectors} onChange={(e) => setVectors(e.target.checked)} className="accent-tide" />
              </label>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          title={expanded ? "Exit fullscreen map" : "Expand map"}
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/95 text-abyss shadow-md ring-1 ring-abyss/10 backdrop-blur hover:bg-tide-100"
        >
          {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>
      </div>

      {/* Live coordinate HUD */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-[500] hidden -translate-x-1/2 rounded-full bg-abyss/80 px-3 py-1 text-[11px] font-medium text-white backdrop-blur sm:block">
        {cursor.lat.toFixed(2)}°, {cursor.lng.toFixed(2)}° · Z{cursor.zoom}
        {allowInspect ? " · Click map to inspect" : ""}
      </div>
    </div>
  );
}
