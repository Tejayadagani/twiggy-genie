"use client";

import React, { useEffect, useRef } from "react";
import type { OrderRecord } from "@/lib/types";

export default function DeliveryMap({ order }: { order: OrderRecord }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);

  useEffect(() => {
    if (!order.tracking_available || !order.start || !order.end || !containerRef.current) return;
    let cancelled = false;
    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current) return;
      if (!mapRef.current) {
        mapRef.current = L.map(containerRef.current);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "© OpenStreetMap",
        }).addTo(mapRef.current);
        layerRef.current = L.layerGroup().addTo(mapRef.current);
      }
      const layer = layerRef.current!;
      layer.clearLayers();
      const progress = order.status === "OUT_FOR_DELIVERY" ? 0.5 : order.status === "DELIVERED" ? 1 : 0;
      const start = order.start!;
      const end = order.end!;
      const rider: [number, number] = [
        start[0] + (end[0] - start[0]) * progress,
        start[1] + (end[1] - start[1]) * progress,
      ];
      L.polyline([start, end], { dashArray: "6", color: "#fc8019", weight: 3 }).addTo(layer);
      L.circleMarker(start, { color: "#1ba672", fillColor: "#1ba672", fillOpacity: 1, radius: 6 })
        .bindTooltip(order.restaurant)
        .addTo(layer);
      L.circleMarker(end, { color: "#282c3f", fillColor: "#282c3f", fillOpacity: 1, radius: 6 })
        .bindTooltip("Delivery area (city centre)")
        .addTo(layer);
      L.circleMarker(rider, { color: "#fc8019", fillColor: "#fc8019", fillOpacity: 1, radius: 9 })
        .bindTooltip("Simulated rider")
        .addTo(layer);
      mapRef.current.fitBounds([start, end], { padding: [25, 25] });
    });
    return () => {
      cancelled = true;
    };
  }, [order]);

  if (!order.tracking_available || !order.start || !order.end) {
    return (
      <p className="mt-2 text-xs text-[#686b78]">
        Live map tracking unavailable (missing coordinates). Order status still persists from the database.
      </p>
    );
  }

  return (
    <div className="mt-2">
      <p className="mb-1.5 text-xs text-[#686b78]">
        Simulated straight-line route to city centre (rider follows server order timeline).
      </p>
      <div ref={containerRef} className="h-[220px] w-full rounded-xl border border-[#e5e7ec]" />
    </div>
  );
}
