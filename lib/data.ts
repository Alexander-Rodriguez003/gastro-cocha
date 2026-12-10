import { cache } from 'react';
import { getServiceSupabase } from './supabase';
import type { Provincia, Plato, Lugar, Resena, LugarConPivot, PlatoConPivot, Especialidad } from './types';
import {
  computeBayesianRating,
  computeGlobalPriorMean,
  computeTrendingScore,
  sortHistoricRanking,
  sortTrendingRanking,
  type InteractionSignal,
} from './ranking';

const db = () => getServiceSupabase();

function isMissingColumnOrTableError(error: any): boolean {
  const code = String(error?.code || "");
  const msg = String(error?.message || "").toLowerCase();
  return (
    code === "PGRST204" ||
    code === "42703" ||
    code === "42P01" ||
    msg.includes("column") ||
    msg.includes("schema cache") ||
    msg.includes("does not exist")
  );
}

function mapProvincia(row: any): Provincia {
  return {
    id: row.id,
    nombre: row.nombre,
    slug: row.slug,
    descripcion: row.descripcion,
    centro_lat: row.centro_lat ? Number(row.centro_lat) : null,
    centro_lng: row.centro_lng ? Number(row.centro_lng) : null,
    zoom_mapa: row.zoom_mapa,
    created_at: row.created_at,
  };
}

function mapPlato(row: any): Plato {
  return {
    id: row.id,
    provincia_id: row.provincia_id,
    nombre: row.nombre,
    slug: row.slug,
    descripcion: row.descripcion,
    historia: row.historia,
    ingredientes: row.ingredientes,
    precio_referencial: row.precio_referencial ? Number(row.precio_referencial) : null,
    destacado: row.destacado,
    activo: row.activo,
    promedio_rating: row.promedio_rating ? Number(row.promedio_rating) : null,
    total_resenas: row.total_resenas ?? 0,
    imagen_url: row.imagen_url,
    created_at: row.created_at,
    provincia: row.provincias ? mapProvincia(row.provincias) : undefined,
  };
}

function mapLugar(row: any): Lugar {
  return {
    id: row.id,
    provincia_id: row.provincia_id,
    nombre: row.nombre,
    slug: row.slug,
    direccion: row.direccion,
    referencia: row.referencia,
    telefono: row.telefono,
    sitio_web: row.sitio_web,
    lat: Number(row.lat),
    lng: Number(row.lng),
    google_maps_url: row.google_maps_url ?? null,
    activo: row.activo,
    aprobado: row.aprobado,
    contacto_propietario: row.contacto_propietario,
    nombre_propietario: row.nombre_propietario,
    email_propietario: row.email_propietario,
    descripcion: row.descripcion,
    imagen_url: row.imagen_url,
    created_at: row.created_at,
    provincia: row.provincias ? mapProvincia(row.provincias) : undefined,
    especialidades: row.especialidades ?? [],
  };
}

function mapResena(row: any): Resena {
  return {
    id: row.id,
    user_id: row.user_id,
    plato_id: row.plato_id,
    lugar_id: row.lugar_id,
    rating: row.rating,
    titulo: row.titulo,
    comentario: row.comentario,
    fecha_visita: row.fecha_visita,
    is_approved: row.is_approved,
    created_at: row.created_at,
    especialidad_nombre: row.especialidad_nombre,
    user: row.users ? { id: row.users.id, name: row.users.name } : undefined,
    plato: row.platos ? mapPlato(row.platos) : undefined,
    lugar: row.lugares ? mapLugar(row.lugares) : undefined,
  };
}

export async function getAllProvincias(): Promise<Provincia[]> {
  const { data, error } = await db().from('provincias').select('*').order('nombre');
  if (error) throw error;
  return (data || []).map(mapProvincia);
}

export const getProvinciaDetail = cache(async (slug: string): Promise<{ provincia: Provincia; platos: Plato[] } | null> => {
  const { data: prov, error } = await db().from('provincias').select('*').eq('slug', slug).single();
  if (error || !prov) return null;
  const { data: platos } = await db().from('platos').select('*').eq('provincia_id', prov.id).eq('activo', true);
  return { provincia: mapProvincia(prov), platos: (platos || []).map(mapPlato) };
});

export async function getPlatosDestacados(): Promise<Plato[]> {
  const { data, error } = await db().from('platos').select('*, provincias(*)').eq('destacado', true).eq('activo', true);
  if (error) throw error;
  return (data || []).map(mapPlato);
}

export const getPlatoDetail = cache(async (slug: string): Promise<{ plato: Plato; lugares: LugarConPivot[]; resenas: Resena[] } | null> => {
  const { data: plato, error } = await db().from('platos').select('*, provincias(*)').eq('slug', slug).single();
  if (error || !plato) return null;

  const { data: pivots } = await db()
    .from('plato_lugar')
    .select('*, lugares(*)')
    .eq('plato_id', plato.id);

  const lugares: LugarConPivot[] = (pivots || [])
    .filter((pv: any) => pv.lugares?.aprobado && pv.lugares?.activo)
    .map((pv: any) => ({
      ...mapLugar(pv.lugares),
      pivot: {
        precio_aproximado: pv.precio_aproximado ? Number(pv.precio_aproximado) : null,
        especialidad: pv.especialidad,
        imagen_url: pv.imagen_url || null,
      },
    }));

  const { data: resenas } = await db()
    .from('resenas')
    .select('*, users(id, name)')
    .eq('plato_id', plato.id)
    .eq('is_approved', true)
    .order('created_at', { ascending: false });

  return { plato: mapPlato(plato), lugares, resenas: (resenas || []).map(mapResena) };
});

export const getLugarDetail = cache(async (slug: string): Promise<{ lugar: Lugar; platos: any[]; resenas: Resena[] } | null> => {
  const { data: lugar, error } = await db().from('lugares').select('*, provincias(*)').eq('slug', slug).single();
  if (error || !lugar || !lugar.aprobado) return null;

  const { data: pivots } = await db()
    .from('plato_lugar')
    .select('*, platos(*)')
    .eq('lugar_id', lugar.id);

  const platos = (pivots || []).map((pv: any) => ({
    ...mapPlato(pv.platos),
    pivot: {
      precio_aproximado: pv.precio_aproximado ? Number(pv.precio_aproximado) : null,
      especialidad: pv.especialidad,
      imagen_url: pv.imagen_url || null,
    },
  }));

  const { data: resenas } = await db()
    .from('resenas')
    .select('*, users(id, name)')
    .eq('lugar_id', lugar.id)
    .eq('is_approved', true)
    .order('created_at', { ascending: false });

  const mappedResenas = (resenas || []).map(mapResena);
  const mappedLugar = mapLugar(lugar);
  if (mappedLugar.especialidades && mappedLugar.especialidades.length > 0) {
    mappedLugar.especialidades = mappedLugar.especialidades.map((esp) => {
      const espName = esp.nombre.trim().toLowerCase();
      const espRevs = mappedResenas.filter(
        (r) => r.especialidad_nombre && r.especialidad_nombre.trim().toLowerCase() === espName
      );
      const count = espRevs.length;
      const avg = count > 0
        ? Number((espRevs.reduce((s, r) => s + r.rating, 0) / count).toFixed(2))
        : null;
      return { ...esp, total_resenas: count, promedio_rating: avg };
    });
  }

  return { lugar: mappedLugar, platos, resenas: mappedResenas };
});

export async function getAllPlatosActive(): Promise<Plato[]> {
  const { data, error } = await db()
    .from('platos')
    .select('*, provincias(*)')
    .eq('activo', true)
    .order('nombre');
  if (error) throw error;
  return (data || []).map(mapPlato);
}

export async function getAllSlugsForSitemap(): Promise<{
  provincias: string[];
  platos: string[];
  lugares: string[];
}> {
  try {
    const [{ data: provs }, { data: plats }, { data: lugs }] = await Promise.all([
      db().from('provincias').select('slug'),
      db().from('platos').select('slug').eq('activo', true),
      db().from('lugares').select('slug').eq('aprobado', true).eq('activo', true),
    ]);
    return {
      provincias: (provs || []).map((r: { slug: string }) => r.slug),
      platos: (plats || []).map((r: { slug: string }) => r.slug),
      lugares: (lugs || []).map((r: { slug: string }) => r.slug),
    };
  } catch {
    return { provincias: [], platos: [], lugares: [] };
  }
}

async function loadRankingRows<Row extends { id: number }>(
  fetchPage: (afterId: number) => PromiseLike<{ data: Row[] | null; error: unknown }>,
): Promise<Row[]> {
  const rows: Row[] = [];
  let afterId = 0;
  while (true) {
    const { data, error } = await fetchPage(afterId);
    if (error) throw error;
    if (!data?.length) return rows;
    rows.push(...data);
    afterId = data[data.length - 1].id;
  }
}

async function getRecentMetricsSafe() {
  try {
    const sinceIso = new Date(Date.now() - 35 * 86_400_000).toISOString();
    const client = db();
    return await loadRankingRows((afterId) => client
      .from('metricas_interaccion')
      .select('id, tipo, entidad_tipo, plato_id, lugar_id, especialidad_nombre, created_at')
      .gte('created_at', sinceIso)
      .gt('id', afterId)
      .order('id')
      .limit(500));
  } catch (error) {
    if (!isMissingColumnOrTableError(error)) console.error('Error leyendo métricas del ranking:', error);
    return [];
  }
}

export async function recordInteractionMetric(input: {
  tipo: 'view' | 'map_click';
  entidad_tipo: 'plato' | 'lugar' | 'especialidad';
  plato_id?: number | null;
  lugar_id?: number | null;
  especialidad_nombre?: string | null;
}): Promise<void> {
  try {
    const { error } = await db().from('metricas_interaccion').insert({
      tipo: input.tipo,
      entidad_tipo: input.entidad_tipo,
      plato_id: input.plato_id ?? null,
      lugar_id: input.lugar_id ?? null,
      especialidad_nombre: input.especialidad_nombre ?? null,
    });
    if (error && !isMissingColumnOrTableError(error)) {
      console.error("Error recording interaction metric:", error.message);
    }
  } catch {
    // Never fail page/API execution due to telemetry
  }
}

async function buildRankingDataset(): Promise<any[]> {
  const client = db();
  const [platos, resenasList, lugaresList, metrics] = await Promise.all([
    loadRankingRows((afterId) => client.from('platos').select('*, provincias(*)').eq('activo', true)
      .gt('id', afterId).order('id').limit(500)),
    loadRankingRows((afterId) => client.from('resenas')
      .select('id, plato_id, lugar_id, especialidad_nombre, rating, fecha_visita, created_at')
      .eq('is_approved', true).gt('id', afterId).order('id').limit(500)),
    loadRankingRows((afterId) => client.from('lugares').select('*, provincias(*)')
      .eq('aprobado', true).eq('activo', true).gt('id', afterId).order('id').limit(500)),
    getRecentMetricsSafe(),
  ]);

  const allRatings = resenasList.map((r: any) => Number(r.rating)).filter((n: number) => Number.isFinite(n));
  const priorMean = computeGlobalPriorMean(allRatings);
  const nowMs = Date.now();

  const typicalRankings = platos.map((p: any) => {
    const reviews = resenasList.filter((r: any) => r.plato_id === p.id);
    const bayes = computeBayesianRating(reviews.map((r: any) => Number(r.rating)), priorMean);
    const interactions: InteractionSignal[] = metrics
      .filter((m: any) => m.plato_id === p.id)
      .map((m: any) => ({ tipo: m.tipo, created_at: m.created_at }));
    const trend = computeTrendingScore(reviews, interactions, nowMs);

    return {
      id: p.id,
      nombre: p.nombre,
      slug: p.slug,
      descripcion: p.descripcion,
      precio_referencial: p.precio_referencial ? Number(p.precio_referencial) : null,
      destacado: !!p.destacado,
      provincia: p.provincias ? mapProvincia(p.provincias) : undefined,
      promedio_rating: bayes.avg,
      bayesian_score: bayes.bayesianScore,
      total_resenas: bayes.count,
      imagen_url: p.imagen_url,
      es_especialidad: false,
      hot_score: trend.hotScore,
      recent_views: trend.recentViews,
      recent_clicks: trend.recentMapClicks,
    };
  });

  // Key specialties per restaurant (lugar_id + lowercase name) so two restaurants never collide
  const specialtiesMap = new Map<
    string,
    {
      id: number;
      nombre: string;
      precio: number | null;
      imagen_url: string | null;
      lugar: any;
      reviews: any[];
    }
  >();

  lugaresList.forEach((l: any) => {
    const espList: Especialidad[] = l.especialidades || [];
    espList.forEach((esp: Especialidad, idx: number) => {
      const cleanName = esp.nombre?.trim();
      if (!cleanName) return;
      const key = `${l.id}::${cleanName.toLowerCase()}`;
      specialtiesMap.set(key, {
        id: 100000 + l.id * 100 + idx,
        nombre: cleanName,
        precio: esp.precio ? Number(esp.precio) : null,
        imagen_url: esp.imagen_url || l.imagen_url || null,
        lugar: l,
        reviews: [],
      });
    });
  });

  resenasList
    .filter((r: any) => r.especialidad_nombre && r.lugar_id)
    .forEach((r: any) => {
      const cleanName = String(r.especialidad_nombre).trim();
      if (!cleanName) return;
      const key = `${r.lugar_id}::${cleanName.toLowerCase()}`;
      specialtiesMap.get(key)?.reviews.push(r);
    });

  const specialtyRankings = Array.from(specialtiesMap.values()).map((sp) => {
    const bayes = computeBayesianRating(sp.reviews.map((r: any) => Number(r.rating)), priorMean);
    const espLower = sp.nombre.toLowerCase();
    const interactions: InteractionSignal[] = [
      ...metrics
        .filter(
          (m: any) =>
            m.lugar_id === sp.lugar.id &&
            m.especialidad_nombre &&
            String(m.especialidad_nombre).trim().toLowerCase() === espLower
        )
        .map((m: any) => ({ tipo: m.tipo, created_at: m.created_at })),
      ...metrics
        .filter((m: any) => m.lugar_id === sp.lugar.id && m.entidad_tipo === 'lugar' && m.tipo === 'map_click')
        .map((m: any) => ({ tipo: 'view' as const, created_at: m.created_at })),
    ];
    const trend = computeTrendingScore(sp.reviews, interactions, nowMs);

    return {
      id: sp.id,
      nombre: sp.nombre,
      slug: sp.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
      descripcion: `Especialidad de la casa en ${sp.lugar.nombre}.`,
      precio_referencial: sp.precio,
      destacado: false,
      provincia: sp.lugar?.provincias ? mapProvincia(sp.lugar.provincias) : undefined,
      promedio_rating: bayes.avg,
      bayesian_score: bayes.bayesianScore,
      total_resenas: bayes.count,
      imagen_url: sp.imagen_url || "/images/placeholder-plate.svg",
      es_especialidad: true,
      lugar_slug: sp.lugar.slug,
      lugar_nombre: sp.lugar.nombre,
      hot_score: trend.hotScore,
      recent_views: trend.recentViews,
      recent_clicks: trend.recentMapClicks,
    };
  });

  return [...typicalRankings, ...specialtyRankings];
}

export async function getRankingGlobal(): Promise<any[]> {
  const items = await buildRankingDataset();
  return sortHistoricRanking(items);
}

export async function getEspecialidadesDestacadas(limit = 6): Promise<any[]> {
  const items = await buildRankingDataset();
  const specialties = items.filter((item) => item.es_especialidad);
  return sortTrendingRanking(specialties).slice(0, limit);
}

export async function getChatbotContext(lat?: number, lng?: number, budget?: number): Promise<string> {
  let query = db()
    .from('plato_lugar')
    .select('*, platos(*), lugares(*)');

  const { data: pivots } = await query;

  let results = (pivots || [])
    .filter((pv: any) => pv.lugares?.aprobado && pv.lugares?.activo)
    .map((pv: any) => {
      const plato = pv.platos;
      const lugar = pv.lugares;
      return {
        plato: plato?.nombre, lugar: lugar?.nombre, direccion: lugar?.direccion,
        precio: pv.precio_aproximado ? Number(pv.precio_aproximado) : null,
        rating: plato?.promedio_rating ? Number(plato.promedio_rating) : null,
        lat: lugar?.lat ? Number(lugar.lat) : 0,
        lng: lugar?.lng ? Number(lugar.lng) : 0,
      };
    }).filter(Boolean);

  if (budget) results = results.filter(r => r.precio !== null && r.precio! <= budget);

  if (lat && lng) {
    const { haversine } = await import('./utils');
    results = results.map(r => ({ ...r, distancia_km: haversine(lat, lng, r.lat, r.lng) }))
      .sort((a: any, b: any) => (a.distancia_km ?? 999) - (b.distancia_km ?? 999));
  }

  return results.slice(0, 15).map((r: any) => {
    let line = `- ${r.plato} en "${r.lugar}"`;
    if (r.precio) line += ` | ${r.precio} Bs`;
    if (r.rating) line += ` | ★${r.rating.toFixed(1)}`;
    if (r.distancia_km) line += ` | ${r.distancia_km.toFixed(1)} km`;
    if (r.direccion) line += ` | ${r.direccion}`;
    return line;
  }).join('\n');
}

export async function getStaticGastroDatabase(): Promise<string> {
  const { data: provincias } = await db().from('provincias').select('*');
  if (!provincias) return '';
  const result: string[] = [];
  for (const prov of provincias) {
    const { data: platosData } = await db().from('platos').select('nombre').eq('provincia_id', prov.id);
    if (platosData && platosData.length > 0) {
      result.push(`- Provincia ${prov.nombre}: ${platosData.map(p => p.nombre).join(', ')}`);
    }
  }
  return result.join('\n');
}

export interface Solicitud {
  id: number; nombre: string; direccion: string; telefono: string;
  nombre_propietario: string; email_propietario: string | null;
  provincia: string; lat: number; lng: number;
  google_maps_url?: string | null;
  platos_que_sirve: string; especialidades: string | null;
  fecha: string; status: "pendiente" | "aprobado" | "rechazado";
}

export async function getSolicitudes(): Promise<Solicitud[]> {
  const { data, error } = await db().from('solicitudes').select('*').order('fecha', { ascending: false });
  if (error) throw error;
  return (data || []).map((r: any) => ({
    ...r,
    lat: Number(r.lat),
    lng: Number(r.lng),
    google_maps_url: r.google_maps_url ?? null,
  }));
}

export async function createSolicitud(data: Omit<Solicitud, "id" | "fecha" | "status">): Promise<Solicitud> {
  const payload = {
    ...data,
    status: 'pendiente',
    fecha: new Date().toISOString().split('T')[0],
  };
  let { data: newSol, error } = await db().from('solicitudes').insert(payload).select().single();
  if (error && isMissingColumnOrTableError(error) && 'google_maps_url' in payload) {
    const { google_maps_url: _omit, ...fallbackPayload } = payload;
    const retry = await db().from('solicitudes').insert(fallbackPayload).select().single();
    newSol = retry.data;
    error = retry.error;
  }
  if (error || !newSol) throw error || new Error("No se pudo crear la solicitud");
  return { ...newSol, lat: Number(newSol.lat), lng: Number(newSol.lng), google_maps_url: newSol.google_maps_url ?? null };
}

export async function updateSolicitudStatus(id: number, status: "aprobado" | "rechazado"): Promise<boolean> {
  if (status === "rechazado") {
    const { data: rejected, error } = await db().from('solicitudes')
      .update({ status }).eq('id', id).eq('status', 'pendiente').select('id').maybeSingle();
    if (error) throw error;
    return Boolean(rejected);
  }

  const { data: solicitud, error } = await db().from('solicitudes').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!solicitud || solicitud.status === 'rechazado') return false;
  if (solicitud.status === 'aprobado') return true;

  const baseSlug = solicitud.nombre.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const slug = await uniqueSlug('lugares', baseSlug);
  const [provincias, platos] = await Promise.all([
    db().from('provincias').select('id, nombre'),
    db().from('platos').select('id, nombre'),
  ]);
  if (provincias.error) throw provincias.error;
  if (platos.error) throw platos.error;

  const provincia = provincias.data.find((p) => p.nombre.toLowerCase() === solicitud.provincia.toLowerCase()) ?? provincias.data[0];
  if (!provincia) throw new Error('Provincia no encontrada');
  const nombresEspecialidades: string[] = solicitud.especialidades?.split(',').map((nombre: string) => nombre.trim()).filter(Boolean) ?? [];
  const especialidades = nombresEspecialidades.map((nombre, i) => ({
    id: 50000 + i, nombre, precio: 25.0, imagen_url: null, total_resenas: 0, promedio_rating: null,
  }));
  const nombresPlatos: string[] = solicitud.platos_que_sirve?.split(',').map((nombre: string) => nombre.trim().toLowerCase()).filter(Boolean) ?? [];
  const platoIds = nombresPlatos.flatMap((nombre) => {
    const plato = platos.data.find((p) => p.nombre.toLowerCase().includes(nombre) || nombre.includes(p.nombre.toLowerCase()));
    return plato ? [plato.id] : [];
  });

  const { data: approved, error: approvalError } = await db().rpc('approve_lugar_solicitud', {
    target_solicitud: id,
    new_lugar: {
      provincia_id: provincia.id, nombre: solicitud.nombre, slug, direccion: solicitud.direccion,
      telefono: solicitud.telefono, lat: solicitud.lat, lng: solicitud.lng, google_maps_url: solicitud.google_maps_url,
      contacto_propietario: solicitud.nombre_propietario, nombre_propietario: solicitud.nombre_propietario,
      email_propietario: solicitud.email_propietario, especialidades,
    },
    target_platos: [...new Set(platoIds)],
  });
  if (approvalError) throw approvalError;
  return Boolean(approved);
}

export async function getReviewsAdmin(): Promise<Resena[]> {
  const { data, error } = await db()
    .from('resenas')
    .select('*, users(id, name), platos(*), lugares(*)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map(mapResena);
}

export async function updateReviewStatus(id: number, approve: boolean): Promise<boolean> {
  const { error } = await db().from('resenas').update({ is_approved: approve, reviewed: true }).eq('id', id);
  if (error) throw error;
  return true;
}

async function recalculatePlatoRating(platoId: number): Promise<void> {
  const { data: rows } = await db()
    .from('resenas')
    .select('rating')
    .eq('plato_id', platoId)
    .eq('is_approved', true);
  const count = (rows || []).length;
  const avg = count > 0
    ? Number(((rows || []).reduce((sum: number, r: any) => sum + Number(r.rating), 0) / count).toFixed(2))
    : null;
  await db().from('platos').update({ promedio_rating: avg, total_resenas: count }).eq('id', platoId);
}

export async function deleteReviewAdmin(id: number): Promise<boolean> {
  const { data: existing } = await db().from('resenas').select('id, plato_id').eq('id', id).single();
  if (!existing) return false;
  const { error } = await db().from('resenas').delete().eq('id', id);
  if (error) throw error;
  if (existing.plato_id) {
    await recalculatePlatoRating(existing.plato_id);
  }
  return true;
}

export async function getAdminStats() {
  const { count: totalPlatos } = await db().from('platos').select('*', { count: 'exact', head: true }).eq('activo', true);
  const { count: totalLugares } = await db().from('lugares').select('*', { count: 'exact', head: true }).eq('aprobado', true);
  const { count: solicitudesPendientes } = await db().from('solicitudes').select('*', { count: 'exact', head: true }).eq('status', 'pendiente');
  const { count: totalResenas } = await db().from('resenas').select('*', { count: 'exact', head: true }).eq('is_approved', true);
  const { count: totalProvincias } = await db().from('provincias').select('*', { count: 'exact', head: true });

  return {
    totalPlatos: totalPlatos || 0, totalLugares: totalLugares || 0,
    solicitudesPendientes: solicitudesPendientes || 0,
    totalResenas: totalResenas || 0, totalProvincias: totalProvincias || 0,
  };
}

export async function getLugaresByProvincia(provinciaSlug?: string): Promise<Lugar[]> {
  let query = db().from('lugares').select('*, provincias(*)').eq('aprobado', true).eq('activo', true);
  if (provinciaSlug) {
    const { data: prov } = await db().from('provincias').select('id').eq('slug', provinciaSlug).single();
    if (prov) query = query.eq('provincia_id', prov.id);
  }
  const { data, error } = await query.order('nombre');
  if (error) throw error;
  return (data || []).map(mapLugar);
}

export async function getAllLugaresAdmin(): Promise<Lugar[]> {
  const { data, error } = await db().from('lugares').select('*, provincias(*)').eq('aprobado', true).order('nombre');
  if (error) throw error;
  return (data || []).map(mapLugar);
}

export async function getProvinciaPorCoordenadas(lat: number, lng: number): Promise<Provincia | null> {
  const { isWithinCochabamba, resolveNearestProvinciaSlug, haversine } = await import("./utils");
  if (!isWithinCochabamba(lat, lng)) return null;

  const { data: provincias } = await db().from('provincias').select('*');
  if (!provincias || provincias.length === 0) return null;

  const anchorSlug = resolveNearestProvinciaSlug(lat, lng);
  if (anchorSlug) {
    const matched = provincias.find((p: any) => p.slug === anchorSlug);
    if (matched) return mapProvincia(matched);
  }

  let nearestProv: any = null;
  let minDist = Infinity;
  provincias.forEach((p: any) => {
    if (p.centro_lat === null || p.centro_lng === null) return;
    const dist = haversine(lat, lng, Number(p.centro_lat), Number(p.centro_lng));
    if (dist < minDist) { minDist = dist; nearestProv = p; }
  });
  return nearestProv ? mapProvincia(nearestProv) : null;
}

export async function getLugarByOwnerEmail(email: string): Promise<Lugar | null> {
  const { data, error } = await db().from('lugares').select('*, provincias(*)')
    .ilike('email_propietario', email).single();
  if (error || !data) return null;
  return mapLugar(data);
}

export async function updateLugarDetails(
  lugarId: number,
  data: {
    telefono: string;
    direccion: string;
    descripcion: string;
    imagen_url?: string | null;
    lat?: number;
    lng?: number;
    google_maps_url?: string | null;
    provincia_slug?: string | null;
  }
): Promise<boolean> {
  const update: Record<string, unknown> = {
    telefono: data.telefono,
    direccion: data.direccion,
    descripcion: data.descripcion,
  };
  if (data.imagen_url !== undefined) update.imagen_url = data.imagen_url || null;
  if (data.lat !== undefined) update.lat = data.lat;
  if (data.lng !== undefined) update.lng = data.lng;
  if (data.google_maps_url !== undefined) update.google_maps_url = data.google_maps_url || null;

  if (data.provincia_slug) {
    const provId = await provinciaIdBySlug(data.provincia_slug);
    if (provId) update.provincia_id = provId;
  } else if (data.lat !== undefined && data.lng !== undefined) {
    const detected = await getProvinciaPorCoordenadas(data.lat, data.lng);
    if (detected) update.provincia_id = detected.id;
  }

  let { error } = await db().from('lugares').update(update).eq('id', lugarId);
  if (error && isMissingColumnOrTableError(error) && 'google_maps_url' in update) {
    const { google_maps_url: _omit, ...fallback } = update;
    const retry = await db().from('lugares').update(fallback).eq('id', lugarId);
    error = retry.error;
  }
  if (error) throw error;
  return true;
}

export async function updateLugarOwnerEmail(lugarId: number, email: string): Promise<boolean> {
  const { error } = await db().from('lugares').update({ email_propietario: email }).eq('id', lugarId);
  if (error) throw error;
  return true;
}

export async function updatePlatoLugarPivot(
  lugarId: number, platoId: number,
  data: { precio_aproximado: number | null; imagen_url?: string | null; especialidad?: boolean }
): Promise<boolean> {
  const { data: existing } = await db().from('plato_lugar')
    .select('id').eq('lugar_id', lugarId).eq('plato_id', platoId).single();

  if (existing) {
    const update: Record<string, unknown> = { precio_aproximado: data.precio_aproximado };
    if (data.imagen_url !== undefined) update.imagen_url = data.imagen_url || null;
    if (data.especialidad !== undefined) update.especialidad = data.especialidad;
    const { error } = await db().from('plato_lugar').update(update).eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await db().from('plato_lugar').insert({
      lugar_id: lugarId, plato_id: platoId,
      precio_aproximado: data.precio_aproximado,
      especialidad: data.especialidad ?? false,
      imagen_url: data.imagen_url || null,
    });
    if (error) throw error;
  }
  return true;
}

export async function removePlatoLugarPivot(lugarId: number, platoId: number): Promise<boolean> {
  const { error } = await db().from('plato_lugar').delete().eq('lugar_id', lugarId).eq('plato_id', platoId);
  if (error) throw error;
  return true;
}

export async function addSpecialty(
  lugarId: number,
  dataItem: { nombre: string; precio: number; imagen_url?: string | null }
): Promise<boolean> {
  const { data: lugar } = await db().from('lugares').select('especialidades').eq('id', lugarId).single();
  if (!lugar) return false;

  const espList: Especialidad[] = lugar.especialidades || [];
  const newId = 50000 + espList.length + Math.floor(Math.random() * 1000);
  espList.push({
    id: newId, nombre: dataItem.nombre, precio: dataItem.precio,
    imagen_url: dataItem.imagen_url || null, total_resenas: 0, promedio_rating: null,
  });

  const { error } = await db().from('lugares').update({ especialidades: espList }).eq('id', lugarId);
  if (error) throw error;
  return true;
}

export async function updateSpecialty(
  lugarId: number,
  specialtyId: number,
  dataItem: { nombre: string; precio: number; imagen_url?: string | null }
): Promise<boolean> {
  const { data: updated, error } = await db().rpc('update_lugar_specialty', {
    target_lugar: lugarId,
    target_specialty: specialtyId,
    new_name: dataItem.nombre,
    new_price: dataItem.precio,
    new_image: dataItem.imagen_url || null,
    replace_image: dataItem.imagen_url !== undefined,
  });
  if (error) throw error;
  return Boolean(updated);
}

export async function deleteSpecialty(lugarId: number, specialtyId: number): Promise<boolean> {
  const { data: lugar } = await db().from('lugares').select('especialidades').eq('id', lugarId).single();
  if (!lugar) return false;

  const espList: Especialidad[] = (lugar.especialidades || []).filter((e: Especialidad) => e.id !== specialtyId);
  const { error } = await db().from('lugares').update({ especialidades: espList }).eq('id', lugarId);
  if (error) throw error;
  return true;
}

export async function getTrendingGlobal(): Promise<any[]> {
  const items = await buildRankingDataset();
  return sortTrendingRanking(items);
}

// =============================================
// CRUD para el panel de administración
// =============================================

export interface AdminPlatoRow {
  id: number;
  nombre: string;
  slug: string;
  provincia_slug: string;
  descripcion: string;
  historia: string | null;
  ingredientes: string | null;
  precio_referencial: number | null;
  destacado: boolean;
  activo: boolean;
  imagen_url: string | null;
}

export interface AdminLugarRow {
  id: number;
  nombre: string;
  slug: string;
  provincia_slug: string;
  direccion: string | null;
  telefono: string | null;
  descripcion: string | null;
  email_propietario: string | null;
  nombre_propietario: string | null;
  lat: number;
  lng: number;
  google_maps_url: string | null;
  activo: boolean;
  aprobado: boolean;
  imagen_url: string | null;
  plato_ids: number[];
}

async function uniqueSlug(table: "platos" | "lugares", base: string, excludeId?: number): Promise<string> {
  const root = base || "nuevo";
  let candidate = root;
  let i = 2;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    let q = db().from(table).select("id").eq("slug", candidate);
    if (excludeId) q = q.neq("id", excludeId);
    const { data } = await q.limit(1);
    if (!data || data.length === 0) return candidate;
    candidate = `${root}-${i++}`;
  }
}

async function provinciaIdBySlug(slug: string): Promise<number | null> {
  const { data } = await db().from("provincias").select("id").eq("slug", slug).single();
  return data?.id ?? null;
}

export async function getPlatosAdmin(): Promise<AdminPlatoRow[]> {
  const { data, error } = await db()
    .from("platos")
    .select("*, provincias(slug)")
    .order("nombre");
  if (error) throw error;
  return (data || []).map((r: any) => ({
    id: r.id,
    nombre: r.nombre,
    slug: r.slug,
    provincia_slug: r.provincias?.slug ?? "",
    descripcion: r.descripcion ?? "",
    historia: r.historia ?? null,
    ingredientes: r.ingredientes ?? null,
    precio_referencial: r.precio_referencial != null ? Number(r.precio_referencial) : null,
    destacado: !!r.destacado,
    activo: r.activo !== false,
    imagen_url: r.imagen_url ?? null,
  }));
}

export async function createPlatoAdmin(input: {
  nombre: string;
  provincia_slug: string;
  precio_referencial?: number | null;
  destacado?: boolean;
  activo?: boolean;
  imagen_url?: string | null;
  descripcion?: string;
  historia?: string | null;
  ingredientes?: string | null;
}): Promise<AdminPlatoRow> {
  const provinciaId = await provinciaIdBySlug(input.provincia_slug);
  if (!provinciaId) throw new Error("Provincia no encontrada");

  const baseSlug = input.nombre
    .toLowerCase()
    .replace(/[ñÑ]/g, "n")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const slug = await uniqueSlug("platos", baseSlug);

  const { data, error } = await db()
    .from("platos")
    .insert({
      provincia_id: provinciaId,
      nombre: input.nombre,
      slug,
      descripcion: input.descripcion ?? "",
      historia: input.historia ?? null,
      ingredientes: input.ingredientes ?? null,
      precio_referencial: input.precio_referencial ?? null,
      destacado: input.destacado ?? false,
      activo: input.activo ?? true,
      imagen_url: input.imagen_url ?? null,
    })
    .select("*, provincias(slug)")
    .single();
  if (error) throw error;

  return {
    id: data.id,
    nombre: data.nombre,
    slug: data.slug,
    provincia_slug: data.provincias?.slug ?? "",
    descripcion: data.descripcion ?? "",
    historia: data.historia ?? null,
    ingredientes: data.ingredientes ?? null,
    precio_referencial: data.precio_referencial != null ? Number(data.precio_referencial) : null,
    destacado: !!data.destacado,
    activo: data.activo !== false,
    imagen_url: data.imagen_url ?? null,
  };
}

export async function updatePlatoAdmin(
  id: number,
  patch: {
    nombre?: string;
    provincia_slug?: string;
    descripcion?: string;
    historia?: string | null;
    ingredientes?: string | null;
    precio_referencial?: number | null;
    destacado?: boolean;
    activo?: boolean;
    imagen_url?: string | null;
  }
): Promise<boolean> {
  const update: Record<string, unknown> = {};
  if (patch.nombre !== undefined) update.nombre = patch.nombre;
  if (patch.descripcion !== undefined) update.descripcion = patch.descripcion;
  if (patch.historia !== undefined) update.historia = patch.historia;
  if (patch.ingredientes !== undefined) update.ingredientes = patch.ingredientes;
  if (patch.precio_referencial !== undefined) update.precio_referencial = patch.precio_referencial;
  if (patch.destacado !== undefined) update.destacado = patch.destacado;
  if (patch.activo !== undefined) update.activo = patch.activo;
  if (patch.imagen_url !== undefined) update.imagen_url = patch.imagen_url;
  if (patch.provincia_slug !== undefined) {
    const provinciaId = await provinciaIdBySlug(patch.provincia_slug);
    if (!provinciaId) throw new Error("Provincia no encontrada");
    update.provincia_id = provinciaId;
  }
  if (Object.keys(update).length === 0) return true;

  const { error } = await db().from("platos").update(update).eq("id", id);
  if (error) throw error;
  return true;
}

export async function deletePlatoAdmin(id: number): Promise<boolean> {
  const { error } = await db().from("platos").delete().eq("id", id);
  if (error) throw error;
  return true;
}

export async function setLugarPlatosAdmin(lugarId: number, platoIds: number[]): Promise<void> {
  const { error } = await db().rpc('replace_lugar_platos', {
    target_lugar: lugarId,
    target_platos: [...new Set(platoIds)],
  });
  if (error) throw error;
}

export async function getLugaresAdminList(): Promise<AdminLugarRow[]> {
  const [{ data, error }, { data: pivots }] = await Promise.all([
    db().from("lugares").select("*, provincias(slug)").order("nombre"),
    db().from("plato_lugar").select("lugar_id, plato_id"),
  ]);
  if (error) throw error;

  const platosByLugar = new Map<number, number[]>();
  (pivots || []).forEach((pv: any) => {
    const lid = Number(pv.lugar_id);
    if (!platosByLugar.has(lid)) platosByLugar.set(lid, []);
    platosByLugar.get(lid)!.push(Number(pv.plato_id));
  });

  return (data || []).map((r: any) => ({
    id: r.id,
    nombre: r.nombre,
    slug: r.slug,
    provincia_slug: r.provincias?.slug ?? "",
    direccion: r.direccion,
    telefono: r.telefono,
    descripcion: r.descripcion ?? null,
    email_propietario: r.email_propietario ?? null,
    nombre_propietario: r.nombre_propietario ?? null,
    lat: Number(r.lat),
    lng: Number(r.lng),
    google_maps_url: r.google_maps_url ?? null,
    activo: r.activo !== false,
    aprobado: !!r.aprobado,
    imagen_url: r.imagen_url ?? null,
    plato_ids: platosByLugar.get(Number(r.id)) ?? [],
  }));
}

export async function createLugarAdmin(input: {
  nombre: string;
  provincia_slug: string;
  direccion?: string | null;
  telefono?: string | null;
  descripcion?: string | null;
  email_propietario?: string | null;
  nombre_propietario?: string | null;
  lat: number;
  lng: number;
  google_maps_url?: string | null;
  activo?: boolean;
  aprobado?: boolean;
  imagen_url?: string | null;
  plato_ids?: number[];
}): Promise<AdminLugarRow> {
  const provinciaId = await provinciaIdBySlug(input.provincia_slug);
  if (!provinciaId) throw new Error("Provincia no encontrada");

  const baseSlug = input.nombre
    .toLowerCase()
    .replace(/[ñÑ]/g, "n")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const slug = await uniqueSlug("lugares", baseSlug);

  const insertPayload: Record<string, unknown> = {
    provincia_id: provinciaId,
    nombre: input.nombre,
    slug,
    direccion: input.direccion ?? null,
    telefono: input.telefono ?? null,
    descripcion: input.descripcion ?? null,
    email_propietario: input.email_propietario ?? null,
    nombre_propietario: input.nombre_propietario ?? null,
    lat: input.lat,
    lng: input.lng,
    google_maps_url: input.google_maps_url ?? null,
    activo: input.activo ?? true,
    aprobado: input.aprobado ?? true,
    imagen_url: input.imagen_url ?? null,
  };

  let { data, error } = await db()
    .from("lugares")
    .insert(insertPayload)
    .select("*, provincias(slug)")
    .single();
  if (error && isMissingColumnOrTableError(error) && "google_maps_url" in insertPayload) {
    const { google_maps_url: _omit, ...fallback } = insertPayload;
    const retry = await db().from("lugares").insert(fallback).select("*, provincias(slug)").single();
    data = retry.data;
    error = retry.error;
  }
  if (error) throw error;

  if (Array.isArray(input.plato_ids) && input.plato_ids.length > 0) {
    await setLugarPlatosAdmin(data.id, input.plato_ids);
  }

  return {
    id: data.id,
    nombre: data.nombre,
    slug: data.slug,
    provincia_slug: data.provincias?.slug ?? "",
    direccion: data.direccion,
    telefono: data.telefono,
    descripcion: data.descripcion ?? null,
    email_propietario: data.email_propietario ?? null,
    nombre_propietario: data.nombre_propietario ?? null,
    lat: Number(data.lat),
    lng: Number(data.lng),
    google_maps_url: data.google_maps_url ?? null,
    activo: data.activo !== false,
    aprobado: !!data.aprobado,
    imagen_url: data.imagen_url ?? null,
    plato_ids: input.plato_ids ?? [],
  };
}

export async function updateLugarAdmin(
  id: number,
  patch: {
    nombre?: string;
    provincia_slug?: string;
    direccion?: string | null;
    telefono?: string | null;
    descripcion?: string | null;
    email_propietario?: string | null;
    nombre_propietario?: string | null;
    lat?: number;
    lng?: number;
    google_maps_url?: string | null;
    activo?: boolean;
    aprobado?: boolean;
    imagen_url?: string | null;
    plato_ids?: number[];
  }
): Promise<boolean> {
  const update: Record<string, unknown> = {};
  if (patch.nombre !== undefined) update.nombre = patch.nombre;
  if (patch.direccion !== undefined) update.direccion = patch.direccion;
  if (patch.telefono !== undefined) update.telefono = patch.telefono;
  if (patch.descripcion !== undefined) update.descripcion = patch.descripcion;
  if (patch.email_propietario !== undefined) update.email_propietario = patch.email_propietario;
  if (patch.nombre_propietario !== undefined) update.nombre_propietario = patch.nombre_propietario;
  if (patch.lat !== undefined) update.lat = patch.lat;
  if (patch.lng !== undefined) update.lng = patch.lng;
  if (patch.google_maps_url !== undefined) update.google_maps_url = patch.google_maps_url;
  if (patch.activo !== undefined) update.activo = patch.activo;
  if (patch.aprobado !== undefined) update.aprobado = patch.aprobado;
  if (patch.imagen_url !== undefined) update.imagen_url = patch.imagen_url;
  if (patch.provincia_slug !== undefined) {
    const provinciaId = await provinciaIdBySlug(patch.provincia_slug);
    if (!provinciaId) throw new Error("Provincia no encontrada");
    update.provincia_id = provinciaId;
  }

  if (Object.keys(update).length > 0) {
    let { error } = await db().from("lugares").update(update).eq("id", id);
    if (error && isMissingColumnOrTableError(error) && "google_maps_url" in update) {
      const { google_maps_url: _omit, ...fallback } = update;
      const retry = await db().from("lugares").update(fallback).eq("id", id);
      error = retry.error;
    }
    if (error) throw error;
  }

  if (Array.isArray(patch.plato_ids)) {
    await setLugarPlatosAdmin(id, patch.plato_ids);
  }
  return true;
}

export async function deleteLugarAdmin(id: number): Promise<boolean> {
  const { error } = await db().from("lugares").delete().eq("id", id);
  if (error) throw error;
  return true;
}

async function getOrCreateGuestUserId(): Promise<number> {
  const guestEmail = "visitante@gastrococha.local";
  const { data: existing } = await db().from("users").select("id").eq("email", guestEmail).single();
  if (existing?.id) return existing.id;

  const { data: created, error } = await db()
    .from("users")
    .insert({
      name: "Visitante",
      email: guestEmail,
      password_hash: "guest-no-login",
      role: "user",
    })
    .select("id")
    .single();
  if (error || !created) throw error || new Error("No se pudo crear usuario visitante");
  return created.id;
}

export async function createResenaBySlug(input: {
  userId?: number | null;
  guestName?: string | null;
  platoSlug?: string;
  lugarSlug?: string;
  especialidadNombre?: string | null;
  rating: number;
  titulo: string | null;
  comentario: string;
}): Promise<{ id: number; authorName: string; especialidadNombre: string | null } | null> {
  let platoId: number | null = null;
  let lugarId: number | null = null;
  let resolvedSpecialty: string | null = null;

  if (input.platoSlug) {
    const { data: plato } = await db()
      .from("platos")
      .select("id")
      .eq("slug", input.platoSlug)
      .eq("activo", true)
      .single();
    if (plato) platoId = plato.id;
  }

  if (input.lugarSlug) {
    const { data: lugar } = await db()
      .from("lugares")
      .select("id, especialidades")
      .eq("slug", input.lugarSlug)
      .eq("aprobado", true)
      .eq("activo", true)
      .single();
    if (lugar) {
      lugarId = lugar.id;
      if (input.especialidadNombre) {
        const cleanTarget = input.especialidadNombre.trim().toLowerCase();
        const match = (lugar.especialidades || []).find(
          (e: Especialidad) => e.nombre?.trim().toLowerCase() === cleanTarget
        );
        if (!match) return null;
        resolvedSpecialty = match.nombre.trim();
      }
    }
  }

  if (!platoId && !lugarId) return null;

  const resolvedUserId = input.userId ?? (await getOrCreateGuestUserId());
  const cleanGuest = input.guestName?.trim();
  const effectiveTitle = !input.userId && cleanGuest
    ? (input.titulo ? `${cleanGuest} — ${input.titulo}` : cleanGuest)
    : input.titulo;

  const { data, error } = await db()
    .from("resenas")
    .insert({
      user_id: resolvedUserId,
      plato_id: platoId,
      lugar_id: lugarId,
      especialidad_nombre: resolvedSpecialty,
      rating: input.rating,
      titulo: effectiveTitle,
      comentario: input.comentario,
      fecha_visita: new Date().toISOString().split("T")[0],
      is_approved: true,
      reviewed: true,
    })
    .select("id")
    .single();

  if (error || !data) throw error || new Error("No se pudo guardar la reseña");

  if (platoId) {
    await recalculatePlatoRating(platoId);
  }

  return {
    id: data.id,
    authorName: cleanGuest || "Visitante",
    especialidadNombre: resolvedSpecialty,
  };
}

export interface FullChatbotContextResult {
  contextText: string;
  topDish: { nombre: string; slug: string; rating: number; total_resenas: number; es_especialidad: boolean; lugar_slug?: string | null } | null;
  nearestPlace: { nombre: string; slug: string; direccion: string | null; lat: number; lng: number; km: number } | null;
  currentPageInfo: { type: "plato" | "negocio" | "provincia" | "other"; slug?: string; nombre?: string } | null;
}

export async function getFullChatbotContext(options: {
  lat?: number;
  lng?: number;
  budget?: number;
  role: "guest" | "user" | "owner" | "admin";
  userEmail?: string;
  pathname?: string;
}): Promise<FullChatbotContextResult> {
  const [{ data: provincias }, { data: platos }, { data: lugares }, { data: pivots }, ranking] =
    await Promise.all([
      db().from("provincias").select("id, nombre, slug").order("nombre"),
      db().from("platos").select("id, nombre, slug, precio_referencial, promedio_rating, total_resenas, provincias(nombre, slug)").eq("activo", true).order("nombre"),
      db().from("lugares").select("id, nombre, slug, direccion, telefono, lat, lng, especialidades, provincias(nombre, slug)").eq("aprobado", true).eq("activo", true).order("nombre"),
      db().from("plato_lugar").select("plato_id, lugar_id, precio_aproximado, especialidad"),
      getRankingGlobal(),
    ]);

  const hasCoords = typeof options.lat === "number" && typeof options.lng === "number" && !Number.isNaN(options.lat) && !Number.isNaN(options.lng);
  const { haversine } = hasCoords ? await import("./utils") : { haversine: null as any };

  const lugaresEnriched = (lugares || []).map((l: any) => {
    const lat = Number(l.lat);
    const lng = Number(l.lng);
    const km = hasCoords ? haversine(options.lat!, options.lng!, lat, lng) : null;
    const myPivots = (pivots || []).filter((pv: any) => pv.lugar_id === l.id);
    const dishEntries = myPivots
      .map((pv: any) => {
        const pl = (platos || []).find((p: any) => p.id === pv.plato_id);
        if (!pl) return null;
        const price = pv.precio_aproximado ? Number(pv.precio_aproximado) : pl.precio_referencial ? Number(pl.precio_referencial) : null;
        return `${pl.nombre}${price ? ` (${price} Bs)` : ""}`;
      })
      .filter(Boolean);
    const specs = (l.especialidades || []).map((e: any) => `${e.nombre}${e.precio ? ` (${e.precio} Bs)` : ""}`);
    return {
      id: l.id,
      nombre: l.nombre,
      slug: l.slug,
      provincia: l.provincias?.nombre || "",
      provinciaSlug: l.provincias?.slug || "",
      direccion: l.direccion,
      lat,
      lng,
      km,
      menu: [...dishEntries, ...specs],
    };
  });

  if (hasCoords) {
    lugaresEnriched.sort((a: any, b: any) => (a.km ?? 9999) - (b.km ?? 9999));
  }

  const sections: string[] = [];

  // 1. Current page context
  let currentPageInfo: FullChatbotContextResult["currentPageInfo"] = { type: "other" };
  const path = (options.pathname || "/").split("?")[0];
  if (path.startsWith("/plato/")) {
    const slug = path.replace("/plato/", "").split("/")[0];
    const match = (platos || []).find((p: any) => p.slug === slug);
    if (match) {
      currentPageInfo = { type: "plato", slug: match.slug, nombre: match.nombre };
      const servingPlaces = (pivots || [])
        .filter((pv: any) => pv.plato_id === match.id)
        .map((pv: any) => lugaresEnriched.find((l: any) => l.id === pv.lugar_id))
        .filter(Boolean)
        .map((l: any) => `${l.nombre} (slug: ${l.slug})`);
      sections.push(
        `[PÁGINA ACTUAL DEL USUARIO]\nEstá viendo la ficha del plato: "${match.nombre}" (slug: ${match.slug}, ruta: /plato/${match.slug}). Locales donde se sirve: ${servingPlaces.join(", ") || "Consultar locales"}.`
      );
    }
  } else if (path.startsWith("/negocio/")) {
    const slug = path.replace("/negocio/", "").split("/")[0];
    const match = lugaresEnriched.find((l: any) => l.slug === slug);
    if (match) {
      currentPageInfo = { type: "negocio", slug: match.slug, nombre: match.nombre };
      sections.push(
        `[PÁGINA ACTUAL DEL USUARIO]\nEstá viendo la ficha del negocio: "${match.nombre}" (slug: ${match.slug}, ruta: /negocio/${match.slug}, provincia: ${match.provincia}). Menú: ${match.menu.join(", ") || "sin platos cargados"}.`
      );
    }
  } else if (path.startsWith("/provincia/")) {
    const slug = path.replace("/provincia/", "").split("/")[0];
    const match = (provincias || []).find((p: any) => p.slug === slug);
    if (match) {
      currentPageInfo = { type: "provincia", slug: match.slug, nombre: match.nombre };
      sections.push(
        `[PÁGINA ACTUAL DEL USUARIO]\nEstá viendo la provincia: "${match.nombre}" (slug: ${match.slug}, ruta: /provincia/${match.slug}).`
      );
    }
  } else {
    sections.push(`[PÁGINA ACTUAL DEL USUARIO]\nRuta actual: ${path}`);
  }

  // 2. GPS Coordinates
  if (hasCoords) {
    sections.push(
      `[UBICACIÓN GPS DEL USUARIO ACTIVA]\nLatitud: ${options.lat!.toFixed(5)}, Longitud: ${options.lng!.toFixed(5)}. Los locales abajo ya están ordenados del más cercano al más lejano.`
    );
  }

  // 3. Top Ranking
  const topRankingLines = (ranking || []).slice(0, 8).map((r: any, idx: number) => {
    const url = r.es_especialidad && r.lugar_slug ? `/negocio/${r.lugar_slug}` : `/plato/${r.slug}`;
    const ratingStr = r.promedio_rating != null ? `★${Number(r.promedio_rating).toFixed(1)}` : "Sin reseñas";
    const placeStr = r.es_especialidad && r.lugar_nombre ? ` (${r.lugar_nombre})` : "";
    return `${idx + 1}. ${r.nombre}${placeStr} | ${ratingStr} (${r.total_resenas} reseñas) | ${r.precio_referencial ? `${r.precio_referencial} Bs` : "Consultar"} | ruta: ${url}`;
  });
  if (topRankingLines.length > 0) {
    sections.push(`[RANKING REAL DE PLATOS (ORDENADO DE MEJOR A MENOR)]\n${topRankingLines.join("\n")}`);
  }

  // 4. All active dishes
  const filteredPlatos = options.budget
    ? (platos || []).filter((p: any) => p.precio_referencial != null && Number(p.precio_referencial) <= options.budget!)
    : (platos || []);
  const platosLines = filteredPlatos.map((p: any) => {
    const precio = p.precio_referencial ? `${Number(p.precio_referencial)} Bs` : "Consultar";
    return `- ${p.nombre} | slug: ${p.slug} | ruta: /plato/${p.slug} | provincia: ${p.provincias?.nombre || "—"} | ${precio}`;
  });
  sections.push(`[TODOS LOS PLATOS TÍPICOS ACTIVOS (${platosLines.length})]\n${platosLines.join("\n")}`);

  // 5. All approved places
  const lugaresLines = lugaresEnriched.map((l: any) => {
    const dist = l.km !== null ? ` | a ${l.km.toFixed(1)} km` : "";
    const menuStr = l.menu.length > 0 ? ` | platos: ${l.menu.join(", ")}` : "";
    return `- ${l.nombre} | slug: ${l.slug} | ruta: /negocio/${l.slug} | provincia: ${l.provincia} | dir: ${l.direccion || "—"} | coords: (${l.lat}, ${l.lng})${dist}${menuStr}`;
  });
  sections.push(`[TODOS LOS LOCALES ACTIVOS Y APROBADOS (${lugaresLines.length})]\n${lugaresLines.join("\n")}`);

  // 6. Provinces
  const provLines = (provincias || []).map((p: any) => `${p.nombre} (/provincia/${p.slug})`);
  sections.push(`[PROVINCIAS (16)]\n${provLines.join(", ")}`);

  // 7. Role-specific context (strictly isolated)
  if (options.role === "owner" && options.userEmail) {
    const myLugar = await getLugarByOwnerEmail(options.userEmail);
    if (myLugar) {
      const myMenu = (pivots || [])
        .filter((pv: any) => pv.lugar_id === myLugar.id)
        .map((pv: any) => {
          const pl = (platos || []).find((p: any) => p.id === pv.plato_id);
          return pl ? `${pl.nombre}: ${pv.precio_aproximado ?? pl.precio_referencial ?? "—"} Bs` : null;
        })
        .filter(Boolean);
      const mySpecs = (myLugar.especialidades || []).map((e) => `${e.nombre}: ${e.precio} Bs`);
      sections.push(
        `[TU NEGOCIO COMO PROPIETARIO]\nNombre: ${myLugar.nombre} (ruta: /negocio/${myLugar.slug})\nDirección: ${myLugar.direccion || "—"}\nTeléfono: ${myLugar.telefono || "—"}\nDescripción: ${myLugar.descripcion || "—"}\nMenú típico: ${myMenu.join(", ") || "sin asignar"}\nEspecialidades propias: ${mySpecs.join(", ") || "ninguna"}`
      );
    } else {
      sections.push(`[TU NEGOCIO COMO PROPIETARIO]\nAún no tienes un local vinculado a tu correo (${options.userEmail}).`);
    }
  } else if (options.role === "admin") {
    const [stats, sols, revs] = await Promise.all([
      getAdminStats(),
      getSolicitudes(),
      getReviewsAdmin(),
    ]);
    const pendingSols = sols.filter((s) => s.status === "pendiente").slice(0, 8).map((s) => `#${s.id} "${s.nombre}" (${s.provincia})`);
    const recentRevs = revs.slice(0, 8).map((r) => `#${r.id} "${r.titulo || "Sin título"}" ★${r.rating} (${r.plato?.nombre || r.lugar?.nombre || "General"})`);
    sections.push(
      `[RESUMEN ADMINISTRATIVO ACTUAL]\nPlatos activos: ${stats.totalPlatos} | Lugares aprobados: ${stats.totalLugares} | Solicitudes pendientes: ${stats.solicitudesPendientes} | Reseñas publicadas: ${stats.totalResenas}\nSolicitudes pendientes: ${pendingSols.join("; ") || "ninguna"}\nReseñas recientes: ${recentRevs.join("; ") || "ninguna"}`
    );
  }

  const topDishRow = ranking?.[0];
  const topDish = topDishRow
    ? {
        nombre: topDishRow.nombre,
        slug: topDishRow.slug,
        rating: Number(topDishRow.promedio_rating || 0),
        total_resenas: Number(topDishRow.total_resenas || 0),
        es_especialidad: Boolean(topDishRow.es_especialidad),
        lugar_slug: topDishRow.lugar_slug ?? null,
      }
    : null;

  const nearestRow = hasCoords && lugaresEnriched.length > 0 ? lugaresEnriched[0] : null;
  const nearestPlace = nearestRow
    ? {
        nombre: nearestRow.nombre,
        slug: nearestRow.slug,
        direccion: nearestRow.direccion,
        lat: nearestRow.lat,
        lng: nearestRow.lng,
        km: Number(nearestRow.km || 0),
      }
    : null;

  return {
    contextText: sections.join("\n\n"),
    topDish,
    nearestPlace,
    currentPageInfo,
  };
}
