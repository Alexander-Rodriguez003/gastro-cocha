import { NextRequest, NextResponse } from "next/server";
import { createSolicitud, getProvinciaPorCoordenadas } from "@/lib/data";
import {
  sanitizeText,
  sanitizeName,
  sanitizeEmail,
  sanitizePhone,
  isValidEmail,
  sanitizeOptionalText,
  isValidLatitude,
  isValidLongitude,
  sanitizeOptionalUrl,
} from "@/lib/validation";
import { isAllowedGoogleMapsUrl, resolveGoogleMapsLocation } from "@/lib/maps";
import { isWithinCochabamba } from "@/lib/utils";
import { PROVINCIAS } from "@/lib/seed-data";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      nombre,
      direccion,
      telefono,
      platos,
      nombre_propietario,
      email_propietario,
      provincia,
      lat,
      lng,
      google_maps_url,
      especialidades,
    } = body;

    if (!nombre || !direccion) {
      return NextResponse.json({ error: "Nombre y dirección son requeridos" }, { status: 400 });
    }

    const cleanNombre = sanitizeName(nombre, 150);
    const cleanDireccion = sanitizeText(direccion, 255);
    if (cleanNombre.length < 2) {
      return NextResponse.json({ error: "El nombre del negocio no es válido" }, { status: 400 });
    }

    let cleanEmail: string | null = null;
    if (email_propietario) {
      cleanEmail = sanitizeEmail(email_propietario);
      if (!isValidEmail(cleanEmail)) {
        return NextResponse.json({ error: "El formato del email del propietario no es válido" }, { status: 400 });
      }
    }

    const rawMapsUrl = typeof google_maps_url === "string" ? google_maps_url.trim() : "";
    let cleanMapsUrl: string | null = null;
    let resolvedLat = isValidLatitude(lat) ? Number(lat) : null;
    let resolvedLng = isValidLongitude(lng) ? Number(lng) : null;
    let resolvedProvincia = sanitizeText(provincia || "Cercado", 100);

    if (rawMapsUrl) {
      if (!isAllowedGoogleMapsUrl(rawMapsUrl)) {
        return NextResponse.json(
          { error: "El enlace de Google Maps no es válido (usa maps.app.goo.gl o google.com/maps)." },
          { status: 400 }
        );
      }
      cleanMapsUrl = sanitizeOptionalUrl(rawMapsUrl, 800);
      if (resolvedLat === null || resolvedLng === null) {
        try {
          const parsed = await resolveGoogleMapsLocation(rawMapsUrl);
          resolvedLat = parsed.lat;
          resolvedLng = parsed.lng;
        } catch {
          return NextResponse.json({ error: "No se pudo ubicar el enlace. Introduce las coordenadas del local o borra el enlace." }, { status: 400 });
        }
      }
    }

    if (resolvedLat !== null && resolvedLng !== null) {
      if (!isWithinCochabamba(resolvedLat, resolvedLng)) {
        return NextResponse.json({ error: "La ubicación debe estar dentro de Cochabamba." }, { status: 400 });
      }
      const detectedProv = await getProvinciaPorCoordenadas(resolvedLat, resolvedLng).catch(() => null);
      if (detectedProv && !provincia) {
        resolvedProvincia = detectedProv.nombre;
      }
    } else {
      const matchProv = PROVINCIAS.find((p) => p.nombre.toLowerCase() === resolvedProvincia.toLowerCase());
      resolvedLat = matchProv?.centro_lat ?? -17.3895;
      resolvedLng = matchProv?.centro_lng ?? -66.1568;
    }

    const newSol = await createSolicitud({
      nombre: cleanNombre,
      direccion: cleanDireccion,
      telefono: telefono ? sanitizePhone(telefono) : "",
      nombre_propietario: nombre_propietario ? sanitizeName(nombre_propietario, 150) : "Usuario Web",
      email_propietario: cleanEmail,
      provincia: resolvedProvincia,
      lat: resolvedLat,
      lng: resolvedLng,
      google_maps_url: cleanMapsUrl,
      platos_que_sirve: platos ? sanitizeText(platos, 500) : "",
      especialidades: sanitizeOptionalText(especialidades, 500),
    });

    return NextResponse.json({ success: true, solicitud: newSol });
  } catch (error) {
    console.error("Error creating solicitud:", error);
    return NextResponse.json({ error: "Error del servidor" }, { status: 500 });
  }
}
