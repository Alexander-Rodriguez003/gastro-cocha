import { isWithinCochabamba, resolveNearestProvinciaSlug } from "./utils";
import { isValidLatitude, isValidLongitude } from "./validation";

export interface ParsedGoogleMapsLocation {
  lat: number;
  lng: number;
  originalUrl: string;
  resolvedUrl: string;
  inCochabamba: boolean;
  provinciaSlug: string | null;
}

const GOOGLE_MAPS_HOST_RE = /^(?:(?:www|maps)\.)?google\.(?:com|com\.bo)$/i;

/** Verifica si una URL corresponde a un dominio legítimo de Google Maps (prevención SSRF). */
export function isAllowedGoogleMapsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" || parsed.port || parsed.username || parsed.password) return false;

    const host = parsed.hostname.toLowerCase();
    if (host === "maps.app.goo.gl" || host === "g.page") return true;
    if (host === "goo.gl") {
      return parsed.pathname === "/maps" || parsed.pathname.startsWith("/maps/");
    }
    if (!GOOGLE_MAPS_HOST_RE.test(host)) return false;
    return host.startsWith("maps.google.") || parsed.pathname === "/maps" ||
      parsed.pathname.startsWith("/maps/") ||
      (parsed.pathname === "/" && (parsed.searchParams.has("q") || parsed.searchParams.has("ll")));
  } catch {
    return false;
  }
}

/** Construye el enlace de Google Maps priorizando la URL exacta guardada si existe. */
export function buildGoogleMapsHref(lugar: {
  lat: number;
  lng: number;
  google_maps_url?: string | null;
}): string {
  if (lugar.google_maps_url && isAllowedGoogleMapsUrl(lugar.google_maps_url)) {
    return lugar.google_maps_url;
  }
  return `https://www.google.com/maps/search/?api=1&query=${lugar.lat},${lugar.lng}`;
}

function buildCoordResult(lat: number, lng: number): { lat: number; lng: number } | null {
  if (!isValidLatitude(lat) || !isValidLongitude(lng)) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

/**
 * Extrae latitud y longitud directamente desde una URL de Google Maps ya expandida.
 * Prioriza `!3dLAT!4dLNG` (pin exacto del lugar) sobre `@LAT,LNG` (centro de vista).
 */
export function extractCoordsFromGoogleMapsUrl(rawUrl: string): { lat: number; lng: number } | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const decoded = (() => {
    try {
      return decodeURIComponent(rawUrl);
    } catch {
      return rawUrl;
    }
  })();

  // 1. Exact place pin in data param: !3d-17.3895!4d-66.1568
  const dataPinMatch = decoded.match(/!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/);
  if (dataPinMatch) {
    const res = buildCoordResult(Number(dataPinMatch[1]), Number(dataPinMatch[2]));
    if (res) return res;
  }

  // 2. Viewport / place coords: /@-17.3895,-66.1568,17z
  const atMatch = decoded.match(/@(-?\d{1,3}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (atMatch) {
    const res = buildCoordResult(Number(atMatch[1]), Number(atMatch[2]));
    if (res) return res;
  }

  // 3. Query parameters: ?q=lat,lng, ?query=lat,lng, ?ll=lat,lng, ?center=lat,lng, ?sll=lat,lng
  try {
    const u = new URL(rawUrl.trim());
    for (const key of ["q", "query", "ll", "center", "sll", "destination"]) {
      const val = u.searchParams.get(key);
      if (!val) continue;
      const coordMatch = val.match(/(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/);
      if (coordMatch) {
        const res = buildCoordResult(Number(coordMatch[1]), Number(coordMatch[2]));
        if (res) return res;
      }
    }
    // 4. Path coords like /search/-17.3895,-66.1568 or /dir//-17.3895,-66.1568
    const pathMatch = u.pathname.match(/\/(-?\d{1,3}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/);
    if (pathMatch) {
      const res = buildCoordResult(Number(pathMatch[1]), Number(pathMatch[2]));
      if (res) return res;
    }
  } catch {
    // Ignore URL parse errors and try regex fallback below
  }

  return null;
}

/** Extrae coordenadas desde el HTML devuelto por Google Maps (og:image center / APP_INITIALIZATION_STATE). */
export function extractCoordsFromGoogleMapsHtml(html: string): { lat: number; lng: number } | null {
  if (!html) return null;

  const patterns = [
    /!3d(-?\d{1,3}\.\d{3,})!4d(-?\d{1,3}\.\d{3,})/,
    /center=(-?\d{1,3}\.\d{3,})(?:,|%2C)(-?\d{1,3}\.\d{3,})/i,
    /@(-?\d{1,3}\.\d{3,}),(-?\d{1,3}\.\d{3,}),\d+(?:\.\d+)?z/,
    /\[null,null,(-?\d{1,3}\.\d{4,}),(-?\d{1,3}\.\d{4,})\]/,
  ];

  for (const re of patterns) {
    const match = html.match(re);
    if (match) {
      const res = buildCoordResult(Number(match[1]), Number(match[2]));
      if (res) return res;
    }
  }

  return null;
}

/**
 * Resuelve cualquier link de Google Maps (incluidos enlaces cortos maps.app.goo.gl)
 * siguiendo redirecciones de forma segura solo entre dominios Google Maps.
 */
export async function resolveGoogleMapsLocation(rawUrl: string): Promise<ParsedGoogleMapsLocation> {
  const trimmed = rawUrl.trim();
  if (!isAllowedGoogleMapsUrl(trimmed)) {
    throw new Error("El enlace debe ser una URL válida de Google Maps (ej. maps.app.goo.gl o google.com/maps).");
  }

  let currentUrl = trimmed;
  let coords = extractCoordsFromGoogleMapsUrl(currentUrl);
  let lastHtml = "";

  if (!coords) {
    const maxHops = 5;
    for (let hop = 0; hop < maxHops; hop++) {
      if (!isAllowedGoogleMapsUrl(currentUrl)) {
        throw new Error("La redirección del enlace no apunta a un dominio válido de Google Maps.");
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);

      let res: Response;
      try {
        res = await fetch(currentUrl, {
          method: "GET",
          redirect: "manual",
          signal: controller.signal,
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; GastroCochaBot/1.0)",
            "Accept-Language": "es-BO,es;q=0.9",
          },
        });
      } finally {
        clearTimeout(timer);
      }

      const locationHeader = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && locationHeader) {
        currentUrl = new URL(locationHeader, currentUrl).toString();
        if (!isAllowedGoogleMapsUrl(currentUrl)) {
          throw new Error("La redirección del enlace no apunta a un dominio válido de Google Maps.");
        }
        coords = extractCoordsFromGoogleMapsUrl(currentUrl);
        if (coords) break;
        continue;
      }

      if (res.ok) {
        if (res.url) {
          currentUrl = res.url;
          coords = extractCoordsFromGoogleMapsUrl(currentUrl);
          if (coords) break;
        }
        lastHtml = await res.text();
        coords = extractCoordsFromGoogleMapsHtml(lastHtml);
      }
      break;
    }
  }

  if (!coords && lastHtml) {
    coords = extractCoordsFromGoogleMapsHtml(lastHtml);
  }

  if (!coords) {
    throw new Error(
      "No se pudieron extraer coordenadas de ese enlace. En Google Maps pulsa 'Compartir → Copiar vínculo' o copia la URL completa desde la barra de direcciones."
    );
  }

  return {
    lat: coords.lat,
    lng: coords.lng,
    originalUrl: trimmed,
    resolvedUrl: currentUrl,
    inCochabamba: isWithinCochabamba(coords.lat, coords.lng),
    provinciaSlug: resolveNearestProvinciaSlug(coords.lat, coords.lng),
  };
}
