import { NextRequest, NextResponse } from "next/server";
import { resolveGoogleMapsLocation, isAllowedGoogleMapsUrl } from "@/lib/maps";
import { getAllProvincias } from "@/lib/data";

const ipLimiter = new Map<string, { count: number; resetTime: number }>();

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    const now = Date.now();
    const record = ipLimiter.get(ip);
    if (record && now < record.resetTime) {
      if (record.count >= 40) {
        return NextResponse.json(
          { error: "Demasiadas solicitudes de ubicación. Espera un minuto." },
          { status: 429 }
        );
      }
      record.count += 1;
    } else {
      ipLimiter.set(ip, { count: 1, resetTime: now + 10 * 60 * 1000 });
    }

    const body = await request.json();
    const rawUrl = typeof body?.url === "string" ? body.url.trim() : "";
    if (!rawUrl) {
      return NextResponse.json({ error: "Pega un enlace de Google Maps." }, { status: 400 });
    }
    if (!isAllowedGoogleMapsUrl(rawUrl)) {
      return NextResponse.json(
        { error: "El enlace debe ser una URL válida de Google Maps (ej. maps.app.goo.gl o google.com/maps)." },
        { status: 400 }
      );
    }

    const parsed = await resolveGoogleMapsLocation(rawUrl);
    let provinciaNombre: string | null = null;
    if (parsed.provinciaSlug) {
      try {
        const provincias = await getAllProvincias();
        provinciaNombre = provincias.find((p) => p.slug === parsed.provinciaSlug)?.nombre ?? null;
      } catch {
        // Non-fatal if DB lookup isn't reachable
      }
    }

    return NextResponse.json({
      success: true,
      lat: parsed.lat,
      lng: parsed.lng,
      originalUrl: parsed.originalUrl,
      resolvedUrl: parsed.resolvedUrl,
      inCochabamba: parsed.inCochabamba,
      provinciaSlug: parsed.provinciaSlug,
      provinciaNombre,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "No se pudo procesar el enlace de Google Maps.";
    return NextResponse.json(
      { error: message },
      { status: 400 }
    );
  }
}
