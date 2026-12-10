import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  getLugarByOwnerEmail,
  updateLugarDetails,
  updatePlatoLugarPivot,
  removePlatoLugarPivot,
  addSpecialty,
  updateSpecialty,
  deleteSpecialty,
  getLugarDetail,
  getAllPlatosActive,
} from "@/lib/data";
import {
  sanitizeText,
  sanitizeName,
  sanitizePhone,
  sanitizeNumber,
  sanitizeOptionalUrl,
  isValidImageRef,
  isValidLatitude,
  isValidLongitude,
} from "@/lib/validation";
import { isAllowedGoogleMapsUrl, resolveGoogleMapsLocation } from "@/lib/maps";
import { isWithinCochabamba } from "@/lib/utils";
import { PROVINCIAS } from "@/lib/seed-data";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "owner") {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const lugar = await getLugarByOwnerEmail(session.email);
  if (!lugar) {
    return NextResponse.json({ error: "Negocio no encontrado o no asignado aún." }, { status: 404 });
  }

  const [details, allPlatos] = await Promise.all([
    getLugarDetail(lugar.slug),
    getAllPlatosActive(),
  ]);
  return NextResponse.json({ success: true, details, allPlatos });
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "owner") {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const lugar = await getLugarByOwnerEmail(session.email);
  if (!lugar) {
    return NextResponse.json({ error: "Negocio no encontrado" }, { status: 404 });
  }

  try {
    const body = await request.json();
    const { action } = body;

    if (action === "update_details") {
      const { telefono, direccion, descripcion, imagen_url, google_maps_url, lat, lng, provincia_slug } = body;

      let cleanImage: string | null | undefined = undefined;
      if (imagen_url !== undefined) {
        const rawImg = String(imagen_url ?? "").trim();
        if (!rawImg) {
          cleanImage = null;
        } else {
          if (!isValidImageRef(rawImg)) {
            return NextResponse.json({ error: "La imagen debe ser una URL válida o ruta interna." }, { status: 400 });
          }
          cleanImage = rawImg;
        }
      }

      let cleanMapsUrl: string | null | undefined = undefined;
      let resolvedLat = lat !== undefined && lat !== null && lat !== "" ? sanitizeNumber(lat) : undefined;
      let resolvedLng = lng !== undefined && lng !== null && lng !== "" ? sanitizeNumber(lng) : undefined;
      let autoProvSlug: string | null = null;

      if (google_maps_url !== undefined) {
        const rawMapsUrl = String(google_maps_url ?? "").trim();
        if (!rawMapsUrl) {
          cleanMapsUrl = null;
        } else {
          if (!isAllowedGoogleMapsUrl(rawMapsUrl)) {
            return NextResponse.json(
              { error: "El enlace de Google Maps no es válido (usa maps.app.goo.gl o google.com/maps)." },
              { status: 400 }
            );
          }
          cleanMapsUrl = sanitizeOptionalUrl(rawMapsUrl, 800);
          if (resolvedLat == null || resolvedLng == null) {
            const parsed = await resolveGoogleMapsLocation(rawMapsUrl);
            resolvedLat = parsed.lat;
            resolvedLng = parsed.lng;
            autoProvSlug = parsed.provinciaSlug;
          }
        }
      }

      if (resolvedLat !== undefined || resolvedLng !== undefined) {
        if (!isValidLatitude(resolvedLat) || !isValidLongitude(resolvedLng)) {
          return NextResponse.json({ error: "Las coordenadas GPS ingresadas no son válidas." }, { status: 400 });
        }
        if (!isWithinCochabamba(Number(resolvedLat), Number(resolvedLng))) {
          return NextResponse.json(
            { error: "La ubicación debe estar dentro del departamento de Cochabamba." },
            { status: 400 }
          );
        }
      }

      let cleanProvSlug: string | null | undefined = undefined;
      const requestedSlug = typeof provincia_slug === "string" ? provincia_slug.trim() : "";
      if (requestedSlug) {
        if (!PROVINCIAS.some((p) => p.slug === requestedSlug)) {
          return NextResponse.json({ error: "La provincia seleccionada no es válida." }, { status: 400 });
        }
        cleanProvSlug = requestedSlug;
      } else if (autoProvSlug) {
        cleanProvSlug = autoProvSlug;
      }

      const ok = await updateLugarDetails(lugar.id, {
        telefono: telefono ? sanitizePhone(telefono) : "",
        direccion: direccion ? sanitizeText(direccion, 255) : "",
        descripcion: descripcion ? sanitizeText(descripcion, 1000) : "",
        imagen_url: cleanImage,
        google_maps_url: cleanMapsUrl,
        lat: resolvedLat !== undefined && resolvedLat !== null ? Number(resolvedLat) : undefined,
        lng: resolvedLng !== undefined && resolvedLng !== null ? Number(resolvedLng) : undefined,
        provincia_slug: cleanProvSlug,
      });
      return NextResponse.json({ success: ok });
    }

    if (action === "update_plato" || action === "assign_plato") {
      const { plato_id, precio_aproximado, imagen_url, especialidad } = body;
      const platoId = sanitizeNumber(plato_id);
      if (!platoId || platoId <= 0) {
        return NextResponse.json({ error: "ID de plato no válido." }, { status: 400 });
      }
      const precio = sanitizeNumber(precio_aproximado);
      if (precio !== null && precio < 0) {
        return NextResponse.json({ error: "El precio no puede ser negativo." }, { status: 400 });
      }

      let cleanImg: string | null | undefined = undefined;
      if (imagen_url !== undefined) {
        const raw = String(imagen_url ?? "").trim();
        if (!raw) {
          cleanImg = null;
        } else if (!isValidImageRef(raw)) {
          return NextResponse.json({ error: "URL de imagen no válida." }, { status: 400 });
        } else {
          cleanImg = raw;
        }
      }

      const ok = await updatePlatoLugarPivot(lugar.id, platoId, {
        precio_aproximado: precio,
        imagen_url: cleanImg,
        especialidad: typeof especialidad === "boolean" ? especialidad : undefined,
      });
      return NextResponse.json({ success: ok });
    }

    if (action === "remove_plato") {
      const platoId = sanitizeNumber(body.plato_id);
      if (!platoId || platoId <= 0) {
        return NextResponse.json({ error: "ID de plato no válido." }, { status: 400 });
      }
      const ok = await removePlatoLugarPivot(lugar.id, platoId);
      return NextResponse.json({ success: ok });
    }

    if (action === "add_specialty") {
      const { nombre, precio, imagen_url } = body;
      if (!nombre) return NextResponse.json({ error: "Nombre es requerido" }, { status: 400 });
      const cleanName = sanitizeName(nombre, 150);
      if (cleanName.length < 2) {
        return NextResponse.json({ error: "El nombre de la especialidad no es válido" }, { status: 400 });
      }
      const numPrecio = sanitizeNumber(precio);
      if (numPrecio === null || numPrecio < 0) {
        return NextResponse.json({ error: "El precio debe ser un número válido." }, { status: 400 });
      }
      const rawImg = String(imagen_url ?? "").trim();
      if (rawImg && !isValidImageRef(rawImg)) {
        return NextResponse.json({ error: "La imagen debe ser una URL válida o ruta interna." }, { status: 400 });
      }
      const ok = await addSpecialty(lugar.id, {
        nombre: cleanName,
        precio: numPrecio,
        imagen_url: rawImg || null,
      });
      return NextResponse.json({ success: ok });
    }

    if (action === "update_specialty") {
      const id = sanitizeNumber(body.specialty_id);
      if (!id) return NextResponse.json({ error: "ID de especialidad no válido" }, { status: 400 });
      const cleanName = sanitizeName(body.nombre, 150);
      if (cleanName.length < 2) {
        return NextResponse.json({ error: "El nombre de la especialidad no es válido" }, { status: 400 });
      }
      const numPrecio = sanitizeNumber(body.precio);
      if (numPrecio === null || numPrecio < 0) {
        return NextResponse.json({ error: "El precio debe ser un número válido." }, { status: 400 });
      }
      let cleanImg: string | null | undefined = undefined;
      if (body.imagen_url !== undefined) {
        const rawImg = String(body.imagen_url ?? "").trim();
        if (!rawImg) {
          cleanImg = null;
        } else if (!isValidImageRef(rawImg)) {
          return NextResponse.json({ error: "La imagen debe ser una URL válida o ruta interna." }, { status: 400 });
        } else {
          cleanImg = rawImg;
        }
      }
      const ok = await updateSpecialty(lugar.id, id, {
        nombre: cleanName,
        precio: numPrecio,
        imagen_url: cleanImg,
      });
      if (!ok) {
        return NextResponse.json({ error: "Especialidad no encontrada." }, { status: 404 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === "delete_specialty") {
      const { specialty_id } = body;
      const id = sanitizeNumber(specialty_id);
      if (!id) return NextResponse.json({ error: "ID de especialidad no válido" }, { status: 400 });
      const ok = await deleteSpecialty(lugar.id, id);
      return NextResponse.json({ success: ok });
    }

    return NextResponse.json({ error: "Acción no soportada" }, { status: 400 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Error interno";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
