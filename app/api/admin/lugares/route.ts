import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import {
  getLugaresAdminList,
  createLugarAdmin,
  updateLugarAdmin,
  deleteLugarAdmin,
} from "@/lib/data";
import {
  sanitizeName,
  sanitizeText,
  sanitizeOptionalText,
  sanitizeEmail,
  isValidEmail,
  sanitizePhone,
  sanitizeNumber,
  sanitizeOptionalUrl,
  isValidImageRef,
  isValidLatitude,
  isValidLongitude,
} from "@/lib/validation";
import { isAllowedGoogleMapsUrl, resolveGoogleMapsLocation } from "@/lib/maps";

export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  try {
    const lugares = await getLugaresAdminList();
    return NextResponse.json({ success: true, lugares });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Error del servidor" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { action } = body;

    if (action === "create") {
      const nombre = sanitizeName(body.nombre, 150);
      if (nombre.length < 2) {
        return NextResponse.json({ error: "El nombre del local no es válido" }, { status: 400 });
      }
      const provincia_slug = sanitizeText(body.provincia_slug, 120);
      if (!provincia_slug) {
        return NextResponse.json({ error: "Selecciona una provincia" }, { status: 400 });
      }
      const rawMapsUrl = typeof body.google_maps_url === "string" ? body.google_maps_url.trim() : "";
      let cleanMapsUrl: string | null = null;
      let resolvedLat = isValidLatitude(body.lat) ? Number(body.lat) : null;
      let resolvedLng = isValidLongitude(body.lng) ? Number(body.lng) : null;

      if (rawMapsUrl) {
        if (!isAllowedGoogleMapsUrl(rawMapsUrl)) {
          return NextResponse.json(
            { error: "El enlace de Google Maps no es válido (usa maps.app.goo.gl o google.com/maps)." },
            { status: 400 }
          );
        }
        cleanMapsUrl = sanitizeOptionalUrl(rawMapsUrl, 800);
        if (resolvedLat === null || resolvedLng === null) {
          const parsed = await resolveGoogleMapsLocation(rawMapsUrl);
          resolvedLat = parsed.lat;
          resolvedLng = parsed.lng;
        }
      }

      if (resolvedLat === null || resolvedLng === null) {
        return NextResponse.json({ error: "Coordenadas GPS no válidas" }, { status: 400 });
      }
      const imagen = body.imagen_url ? String(body.imagen_url) : null;
      if (imagen && !isValidImageRef(imagen)) {
        return NextResponse.json({ error: "La imagen debe ser una URL http(s) o una ruta interna" }, { status: 400 });
      }

      let cleanOwnerEmail: string | null = null;
      if (body.email_propietario && String(body.email_propietario).trim()) {
        cleanOwnerEmail = sanitizeEmail(String(body.email_propietario));
        if (!isValidEmail(cleanOwnerEmail)) {
          return NextResponse.json({ error: "El email del propietario no es válido" }, { status: 400 });
        }
      }

      const platoIds = Array.isArray(body.plato_ids)
        ? body.plato_ids.map(Number).filter((n: number) => Number.isFinite(n) && n > 0)
        : undefined;

      const lugar = await createLugarAdmin({
        nombre,
        provincia_slug,
        direccion: body.direccion ? sanitizeText(body.direccion, 255) : null,
        telefono: body.telefono ? sanitizePhone(body.telefono) : null,
        descripcion: sanitizeOptionalText(body.descripcion, 1200),
        nombre_propietario: body.nombre_propietario ? sanitizeName(body.nombre_propietario, 100) : null,
        email_propietario: cleanOwnerEmail,
        lat: resolvedLat,
        lng: resolvedLng,
        google_maps_url: cleanMapsUrl,
        activo: body.activo !== false,
        aprobado: body.aprobado !== false,
        imagen_url: imagen,
        plato_ids: platoIds,
      });
      return NextResponse.json({ success: true, lugar });
    }

    if (action === "update") {
      const id = sanitizeNumber(body.id);
      if (!id) return NextResponse.json({ error: "ID no válido" }, { status: 400 });

      const patch: Record<string, unknown> = {};

      if (body.nombre !== undefined) {
        const nombre = sanitizeName(body.nombre, 150);
        if (nombre.length < 2) {
          return NextResponse.json({ error: "El nombre del local no es válido" }, { status: 400 });
        }
        patch.nombre = nombre;
      }
      if (body.provincia_slug !== undefined) {
        const slug = sanitizeText(body.provincia_slug, 120);
        if (!slug) return NextResponse.json({ error: "Provincia no válida" }, { status: 400 });
        patch.provincia_slug = slug;
      }
      if (body.direccion !== undefined) {
        patch.direccion = body.direccion ? sanitizeText(body.direccion, 255) : null;
      }
      if (body.telefono !== undefined) {
        patch.telefono = body.telefono ? sanitizePhone(body.telefono) : null;
      }
      if (body.descripcion !== undefined) {
        patch.descripcion = sanitizeOptionalText(body.descripcion, 1200);
      }
      if (body.nombre_propietario !== undefined) {
        patch.nombre_propietario = body.nombre_propietario ? sanitizeName(body.nombre_propietario, 100) : null;
      }
      if (body.email_propietario !== undefined) {
        const rawEmail = String(body.email_propietario ?? "").trim();
        if (!rawEmail) {
          patch.email_propietario = null;
        } else {
          const cleanOwnerEmail = sanitizeEmail(rawEmail);
          if (!isValidEmail(cleanOwnerEmail)) {
            return NextResponse.json({ error: "El email del propietario no es válido" }, { status: 400 });
          }
          patch.email_propietario = cleanOwnerEmail;
        }
      }
      if (body.google_maps_url !== undefined) {
        const rawMapsUrl = typeof body.google_maps_url === "string" ? body.google_maps_url.trim() : "";
        if (!rawMapsUrl) {
          patch.google_maps_url = null;
        } else {
          if (!isAllowedGoogleMapsUrl(rawMapsUrl)) {
            return NextResponse.json(
              { error: "El enlace de Google Maps no es válido (usa maps.app.goo.gl o google.com/maps)." },
              { status: 400 }
            );
          }
          patch.google_maps_url = sanitizeOptionalUrl(rawMapsUrl, 800);
        }
      }
      if (body.lat !== undefined) {
        if (!isValidLatitude(body.lat)) {
          return NextResponse.json({ error: "Latitud no válida" }, { status: 400 });
        }
        patch.lat = Number(body.lat);
      }
      if (body.lng !== undefined) {
        if (!isValidLongitude(body.lng)) {
          return NextResponse.json({ error: "Longitud no válida" }, { status: 400 });
        }
        patch.lng = Number(body.lng);
      }
      if (Array.isArray(body.plato_ids)) {
        patch.plato_ids = body.plato_ids.map(Number).filter((n: number) => Number.isFinite(n) && n > 0);
      }
      if (body.activo !== undefined) patch.activo = !!body.activo;
      if (body.aprobado !== undefined) patch.aprobado = !!body.aprobado;
      if (body.imagen_url !== undefined) {
        const imagen = body.imagen_url ? String(body.imagen_url) : null;
        if (imagen && !isValidImageRef(imagen)) {
          return NextResponse.json({ error: "La imagen debe ser una URL http(s) o una ruta interna" }, { status: 400 });
        }
        patch.imagen_url = imagen;
      }

      await updateLugarAdmin(id, patch as any);
      return NextResponse.json({ success: true });
    }

    if (action === "delete") {
      const id = sanitizeNumber(body.id);
      if (!id) return NextResponse.json({ error: "ID no válido" }, { status: 400 });
      await deleteLugarAdmin(id);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Error del servidor" }, { status: 500 });
  }
}
