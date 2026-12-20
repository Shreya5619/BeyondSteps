import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useNavigate } from "react-router-dom";
import type { VenueRecord } from "../../../packages/contracts/catalog";

// ---------------------------------------------------------------------------
// Config resolution
// ---------------------------------------------------------------------------
// Production: deploy.mjs writes window.FROST.mapKey and window.FROST.mapRegion
// Local dev:  set VITE_MAP_API_KEY and VITE_MAP_REGION in .env
// FROST type is extended in client.ts to include mapKey and mapRegion.

const mapKey =
  (window.FROST?.mapKey ?? import.meta.env.VITE_MAP_API_KEY) as
    | string
    | undefined;
const mapRegion =
  (window.FROST?.mapRegion ??
    import.meta.env.VITE_MAP_REGION ??
    "us-east-1") as string;

export function styleUrl(): string {
  if (mapKey) {
    // Requires map actions on the Amazon Location default provider.
    return `https://maps.geo.${mapRegion}.amazonaws.com/v2/styles/Standard/descriptor?key=${encodeURIComponent(mapKey)}`;
  }
  throw new Error("Set VITE_MAP_API_KEY or configure the deployed Amazon Location map key.");
}

const ROUTE_SOURCE = "beyond-route";
const ROAD_SOURCE = "beyond-road-segments";
const POSITION_SOURCE = "beyond-position";
const VENUES_SOURCE = "beyond-venues";

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function Atlas({
  items,
  line,
  position,
  roadSegments,
  selectedRoadSegment,
  onRoadSegmentSelect,
}: {
  items: readonly VenueRecord[];
  line?: number[][];
  position?: { lat: number; lon: number; heading?:number|null };
  roadSegments?: { key: string; reportKey?: string; line: number[][] }[];
  selectedRoadSegment?: string;
  onRoadSegmentSelect?: (key: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map>();
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const latest = useRef({applyItems,applyLine,applyPosition,applyRoadSegments});
  latest.current = {applyItems,applyLine,applyPosition,applyRoadSegments};
  const readyRef = useRef(false);
  const nav = useNavigate();

  // Serialise props for effect deps
  const itemsKey = JSON.stringify(
    items.map(({ id, lat, lon, name }) => [id, lat, lon, name]),
  );
  const lineKey = JSON.stringify(line ?? []);

  // -------------------------------------------------------------------------
  // Initialise map once
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!el.current) return;

    const m = new maplibregl.Map({
      container: el.current,
      style: styleUrl(),
      center: [77.6412, 12.9717], // [lon, lat] – Indiranagar default
      zoom: 13,
      attributionControl: false,
    });

    m.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-right",
    );

    mapRef.current = m;

    m.on("style.load", () => {
      if (m.getSource(ROUTE_SOURCE)) return;
      // Route source + layer
      m.addSource(ROUTE_SOURCE, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      m.addLayer({
        id: ROUTE_SOURCE + "-casing",
        type: "line",
        source: ROUTE_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": 10, "line-opacity": 0.9 },
      });

      m.addSource(ROAD_SOURCE, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({
        id: ROAD_SOURCE + "-hit",
        type: "line",
        source: ROAD_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#000000", "line-width": 18, "line-opacity": 0.01 },
      });
      m.addLayer({
        id: ROAD_SOURCE + "-visible",
        type: "line",
        source: ROAD_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["case", ["==", ["get", "key"], selectedRoadSegment ?? ""], "#f4b942", "#357e73"], "line-width": 9, "line-opacity": 0.88 },
      });
      m.on("click", ROAD_SOURCE + "-hit", (event) => {
        const key = event.features?.[0]?.properties?.key;
        if (typeof key === "string") latest.current.applyRoadSegments(m, key);
      });
      m.on("mouseenter", ROAD_SOURCE + "-hit", () => { m.getCanvas().style.cursor = "pointer"; });
      m.on("mouseleave", ROAD_SOURCE + "-hit", () => { m.getCanvas().style.cursor = ""; });
      m.addLayer({
        id: ROUTE_SOURCE + "-fill",
        type: "line",
        source: ROUTE_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#e05a2a", "line-width": 7, "line-opacity": 1 },
      });

      // User position source + layer
      m.addSource(POSITION_SOURCE, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      m.addLayer({
        id: POSITION_SOURCE + "-halo",
        type: "circle",
        source: POSITION_SOURCE,
        paint: {
          "circle-radius": 23,
          "circle-color": "#3989ff",
          "circle-opacity": 0.16,
          "circle-blur": 0.55,
        },
      });
      m.addLayer({
        id: POSITION_SOURCE + "-dot",
        type: "circle",
        source: POSITION_SOURCE,
        paint: {
          "circle-radius": 8,
          "circle-color": "#2878e8",
          "circle-stroke-width": 3.5,
          "circle-stroke-color": "#ffffff",
        },
      });
      m.addLayer({id:POSITION_SOURCE+"-heading",type:"symbol",source:POSITION_SOURCE,layout:{"text-field":"\u25B2","text-size":21,"text-offset":[0,-1.35],"text-allow-overlap":true,"text-rotate":["get","heading"],"text-rotation-alignment":"map"},paint:{"text-color":"#1558b0","text-halo-color":"#ffffff","text-halo-width":2.5}});

      readyRef.current = true;

      // Flush any props that arrived before the style loaded
      latest.current.applyItems(m);
      latest.current.applyLine(m);
      latest.current.applyPosition(m);
      latest.current.applyRoadSegments(m);
    });

    return () => {
      readyRef.current = false;
      markersRef.current.forEach((mk) => mk.remove());
      markersRef.current = [];
      mapRef.current = undefined;
      m.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // -------------------------------------------------------------------------
  // Helpers that push data into an already-loaded map
  // -------------------------------------------------------------------------
  function applyItems(m: maplibregl.Map) {
    // Remove old markers
    markersRef.current.forEach((mk) => mk.remove());
    markersRef.current = [];

    const bounds = new maplibregl.LngLatBounds();

    for (const venue of items) {
      bounds.extend([venue.lon, venue.lat]);

      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "venue-pin";
      dot.setAttribute("aria-label", `Open ${venue.name}`);
      dot.innerHTML = '<span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M7 3v7m3-7v7M7 7h3m-1.5 3v11M16 3v18m0-18c2.4 2.2 3 5.1 0 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';

      const mk = new maplibregl.Marker({ element: dot, anchor: "bottom" })
        .setLngLat([venue.lon, venue.lat])
        .setPopup(
          new maplibregl.Popup({ offset: 14, closeButton: false }).setText(
            venue.name,
          ),
        )
        .addTo(m);

      dot.addEventListener("click", () => nav("/venue/" + venue.id));
      markersRef.current.push(mk);
    }

    if (!bounds.isEmpty()) {
      m.fitBounds(bounds, { padding: 48, maxZoom: 15, animate: false });
    }
  }

  function applyLine(m: maplibregl.Map) {
    const src = m.getSource(ROUTE_SOURCE) as
      | maplibregl.GeoJSONSource
      | undefined;
    if (!src) return;

    if (!line || line.length < 2) {
      src.setData({ type: "FeatureCollection", features: [] });
      return;
    }

    // line is [lon, lat][] from the backend – GeoJSON wants [lon, lat] too
    const geojson = {
      type: "FeatureCollection" as const,
      features: [
        {
          type: "Feature" as const,
          properties: {},
          geometry: { type: "LineString" as const, coordinates: line },
        },
      ],
    };
    src.setData(geojson);

    // Extend bounds to include the route
    const bounds = new maplibregl.LngLatBounds();
    for (const pt of line) bounds.extend(pt as [number, number]);
    for (const venue of items) bounds.extend([venue.lon, venue.lat]);
    if (!bounds.isEmpty()) {
      m.fitBounds(bounds, { padding: 48, maxZoom: 15, animate: false });
    }
  }

  function applyPosition(m: maplibregl.Map) {
    const src = m.getSource(POSITION_SOURCE) as
      | maplibregl.GeoJSONSource
      | undefined;
    if (!src) return;

    if (!position) {
      src.setData({ type: "FeatureCollection", features: [] });
      return;
    }

    src.setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {heading:position.heading??0},
          geometry: {
            type: "Point",
            coordinates: [position.lon, position.lat],
          },
        },
      ],
    });
    // Keep the walker in view as GPS updates arrive, like navigation mode.
    if (!line?.length) m.easeTo({ center: [position.lon, position.lat], duration: 450 });
  }

  function applyRoadSegments(m: maplibregl.Map, clickedKey?: string) {
    const src = m.getSource(ROAD_SOURCE) as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: "FeatureCollection",
      features: (roadSegments ?? []).filter(s => s.line.length > 1).map(s => ({
        type: "Feature" as const,
        properties: { key: s.key },
        geometry: { type: "LineString" as const, coordinates: s.line },
      })),
    });
    const layer = m.getLayer(ROAD_SOURCE + "-visible");
    if (layer) m.setPaintProperty(ROAD_SOURCE + "-visible", "line-color", ["case", ["==", ["get", "key"], selectedRoadSegment ?? clickedKey ?? ""], "#f4b942", "#357e73"]);
    if (clickedKey) onRoadSegmentSelect?.(clickedKey);
  }

  // -------------------------------------------------------------------------
  // React to prop changes after initial load
  // -------------------------------------------------------------------------
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !readyRef.current) return;
    applyItems(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey]);

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !readyRef.current) return;
    applyLine(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineKey, itemsKey]);

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !readyRef.current) return;
    applyPosition(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position]);

  const roadSegmentsKey = JSON.stringify(roadSegments ?? []);
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !readyRef.current) return;
    applyRoadSegments(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roadSegmentsKey, selectedRoadSegment]);

  return <div className="atlas" aria-label="Neighbourhood map" ref={el} />;
}
