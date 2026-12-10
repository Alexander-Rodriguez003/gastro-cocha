import { NextRequest, NextResponse } from "next/server";
import { recordInteractionMetric } from "@/lib/data";
import { sanitizeNumber, sanitizeOptionalText } from "@/lib/validation";

const ipMetricLimiter = new Map<string, { count: number; resetTime: number }>();

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    const now = Date.now();
    const record = ipMetricLimiter.get(ip);
    if (record && now < record.resetTime) {
      if (record.count >= 120) {
        return NextResponse.json({ ok: true, skipped: true });
      }
      record.count += 1;
    } else {
      ipMetricLimiter.set(ip, { count: 1, resetTime: now + 10 * 60 * 1000 });
    }

    const body = await request.json().catch(() => null);
    if (!body) return NextResponse.json({ ok: false }, { status: 400 });

    const tipo = body.tipo === "map_click" ? "map_click" : body.tipo === "view" ? "view" : null;
    const entidadTipo =
      body.entidad_tipo === "plato" ||
      body.entidad_tipo === "lugar" ||
      body.entidad_tipo === "especialidad"
        ? body.entidad_tipo
        : null;

    if (!tipo || !entidadTipo) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const platoId = sanitizeNumber(body.plato_id);
    const lugarId = sanitizeNumber(body.lugar_id);
    const especialidadNombre = sanitizeOptionalText(body.especialidad_nombre, 150);

    if (!platoId && !lugarId) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    await recordInteractionMetric({
      tipo,
      entidad_tipo: entidadTipo,
      plato_id: platoId,
      lugar_id: lugarId,
      especialidad_nombre: especialidadNombre,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
