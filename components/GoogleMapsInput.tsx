"use client";

import { useRef, useState } from "react";
import { MapPin, ExternalLink, Sparkles, Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { buildGoogleMapsHref, isAllowedGoogleMapsUrl } from "@/lib/maps";

interface LocationUpdate {
  googleMapsUrl: string;
  lat: number | null;
  lng: number | null;
  provinciaSlug?: string | null;
  provinciaNombre?: string | null;
  inCochabamba?: boolean;
}

interface GoogleMapsInputProps {
  googleMapsUrl: string;
  lat: number | null;
  lng: number | null;
  onChange: (next: LocationUpdate) => void;
  requireCoords?: boolean;
  label?: string;
  helperText?: string;
}

export function GoogleMapsInput({
  googleMapsUrl,
  lat,
  lng,
  onChange,
  requireCoords = false,
  label = "Enlace de ubicación en Google Maps",
  helperText = "Pega cualquier enlace de Google Maps (incluido maps.app.goo.gl) para extraer automáticamente las coordenadas y la provincia.",
}: GoogleMapsInputProps) {
  const [resolving, setResolving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [warningMsg, setWarningMsg] = useState("");
  const lastResolvedRef = useRef<string>(googleMapsUrl.trim());
  const resolutionRef = useRef(0);

  const resolveUrl = async (rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      setErrorMsg("");
      setStatusMsg("");
      setWarningMsg("");
      return;
    }

    const resolution = ++resolutionRef.current;
    setResolving(true);
    setErrorMsg("");
    setStatusMsg("");
    setWarningMsg("");

    try {
      const res = await fetch("/api/maps/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await res.json();
      if (resolution !== resolutionRef.current) return;

      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "No se pudieron extraer coordenadas del enlace.");
        return;
      }

      lastResolvedRef.current = trimmed;
      onChange({
        googleMapsUrl: trimmed,
        lat: Number(data.lat),
        lng: Number(data.lng),
        provinciaSlug: data.provinciaSlug ?? null,
        provinciaNombre: data.provinciaNombre ?? null,
        inCochabamba: Boolean(data.inCochabamba),
      });

      if (!data.inCochabamba) {
        setWarningMsg(
          `Coordenadas detectadas (${Number(data.lat).toFixed(5)}, ${Number(data.lng).toFixed(5)}), pero parecen estar fuera de Cochabamba.`
        );
      } else {
        setStatusMsg(
          `Ubicación detectada: ${Number(data.lat).toFixed(5)}, ${Number(data.lng).toFixed(5)}${
            data.provinciaNombre ? ` · Provincia sugerida: ${data.provinciaNombre}` : ""
          }`
        );
      }
    } catch {
      if (resolution === resolutionRef.current) setErrorMsg("Error de conexión al resolver el enlace de Google Maps.");
    } finally {
      if (resolution === resolutionRef.current) setResolving(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text");
    if (pasted && /^https?:\/\//i.test(pasted.trim())) {
      setTimeout(() => resolveUrl(pasted), 30);
    }
  };

  const hasValidCoords = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);
  const previewHref = hasValidCoords
    ? buildGoogleMapsHref({ lat, lng, google_maps_url: googleMapsUrl || null })
    : isAllowedGoogleMapsUrl(googleMapsUrl) ? googleMapsUrl.trim() : null;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "0.65rem",
        padding: "0.95rem 1rem",
        borderRadius: "var(--radius-md)",
        border: "1px solid var(--color-border)",
        background: "var(--color-cream)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
        <label style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--color-ink)", display: "inline-flex", alignItems: "center", gap: 6 }}>
          <MapPin size={15} color="var(--color-amber)" />
          {label}
        </label>
        {previewHref && (
          <a
            href={previewHref}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontSize: "0.75rem",
              fontWeight: 600,
              color: "var(--color-primary-dark)",
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              textDecoration: "underline",
              textUnderlineOffset: "2px",
            }}
          >
            <ExternalLink size={12} /> Probar pin en Maps
          </a>
        )}
      </div>

      <p style={{ fontSize: "0.74rem", color: "var(--color-muted)", margin: 0, lineHeight: 1.45 }}>
        {helperText}
      </p>

      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        <input
          type="url"
          value={googleMapsUrl}
          onChange={(e) => {
            resolutionRef.current++;
            setResolving(false);
            setErrorMsg("");
            setStatusMsg("");
            setWarningMsg("");
            onChange({
              googleMapsUrl: e.target.value,
              lat: e.target.value.trim() ? null : lat,
              lng: e.target.value.trim() ? null : lng,
            });
          }}
          onPaste={handlePaste}
          onBlur={() => {
            const trimmed = googleMapsUrl.trim();
            if (trimmed && /^https?:\/\//i.test(trimmed) && trimmed !== lastResolvedRef.current && !resolving) {
              void resolveUrl(trimmed);
            }
          }}
          placeholder="https://maps.app.goo.gl/... o https://www.google.com/maps/..."
          className="input-editorial"
          style={{ flex: 1, minWidth: 200, padding: "0.5rem 0.75rem", fontSize: "0.84rem" }}
        />
        <button
          type="button"
          onClick={() => resolveUrl(googleMapsUrl)}
          disabled={resolving || !googleMapsUrl.trim()}
          className="btn-secondary"
          style={{
            padding: "0.48rem 0.9rem",
            fontSize: "0.78rem",
            whiteSpace: "nowrap",
            opacity: resolving || !googleMapsUrl.trim() ? 0.6 : 1,
          }}
        >
          {resolving ? (
            <>
              <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> Leyendo...
            </>
          ) : (
            <>
              <Sparkles size={14} /> Extraer GPS
            </>
          )}
        </button>
      </div>

      {statusMsg && (
        <div
          role="status"
          style={{
            fontSize: "0.76rem",
            color: "var(--color-secondary-dark)",
            background: "var(--color-surface-green)",
            padding: "0.45rem 0.7rem",
            borderRadius: "var(--radius-md)",
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={14} style={{ flexShrink: 0 }} />
          <span>{statusMsg}</span>
        </div>
      )}

      {warningMsg && (
        <div
          role="alert"
          style={{
            fontSize: "0.76rem",
            color: "#92400E",
            background: "#FEF3C7",
            padding: "0.45rem 0.7rem",
            borderRadius: "var(--radius-md)",
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontWeight: 600,
          }}
        >
          <AlertTriangle size={14} style={{ flexShrink: 0 }} />
          <span>{warningMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          style={{
            fontSize: "0.76rem",
            color: "var(--color-danger)",
            background: "var(--color-danger-bg)",
            padding: "0.45rem 0.7rem",
            borderRadius: "var(--radius-md)",
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontWeight: 500,
          }}
        >
          <AlertTriangle size={14} style={{ flexShrink: 0 }} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.65rem" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <label style={{ fontSize: "0.74rem", fontWeight: 600, color: "var(--color-text-muted)" }}>
            Latitud (GPS)
          </label>
          <input
            type="number"
            step="any"
            required={requireCoords}
            value={lat ?? ""}
            onChange={(e) => {
              const v = e.target.value === "" ? null : Number(e.target.value);
              onChange({ googleMapsUrl, lat: Number.isFinite(v) ? v : null, lng });
            }}
            placeholder="-17.3895"
            className="input-editorial"
            style={{ padding: "0.45rem 0.65rem", fontSize: "0.84rem" }}
          />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <label style={{ fontSize: "0.74rem", fontWeight: 600, color: "var(--color-text-muted)" }}>
            Longitud (GPS)
          </label>
          <input
            type="number"
            step="any"
            required={requireCoords}
            value={lng ?? ""}
            onChange={(e) => {
              const v = e.target.value === "" ? null : Number(e.target.value);
              onChange({ googleMapsUrl, lat, lng: Number.isFinite(v) ? v : null });
            }}
            placeholder="-66.1568"
            className="input-editorial"
            style={{ padding: "0.45rem 0.65rem", fontSize: "0.84rem" }}
          />
        </div>
      </div>
    </div>
  );
}
