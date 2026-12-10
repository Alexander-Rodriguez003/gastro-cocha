export interface ReviewSignal {
  rating: number;
  fecha_visita?: string | null;
  created_at?: string | null;
}

export interface InteractionSignal {
  tipo: "view" | "map_click";
  created_at: string;
}

const MS_PER_DAY = 86_400_000;
const HALF_LIFE_DAYS = 14;
const DECAY_LAMBDA = Math.LN2 / HALF_LIFE_DAYS;
const MAX_TRENDING_AGE_DAYS = 60;

/**
 * Calcula el promedio global base para suavizado bayesiano a partir de reseñas reales.
 */
export function computeGlobalPriorMean(ratings: number[], fallback = 4.2): number {
  if (ratings.length < 3) return fallback;
  const mean = ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
  return Number(Math.min(4.7, Math.max(3.4, mean)).toFixed(3));
}

/**
 * Promedio bayesiano ponderado: evita que 1 sola reseña de 5★ supere a 20 reseñas de 4.8★,
 * y nunca inventa un puntaje ficticio para platos con 0 reseñas.
 */
export function computeBayesianRating(
  ratings: number[],
  priorMean = 4.2,
  confidenceWeight = 3
): { avg: number | null; bayesianScore: number; count: number } {
  const count = ratings.length;
  if (count === 0) {
    return { avg: null, bayesianScore: 0, count: 0 };
  }
  const sum = ratings.reduce((acc, r) => acc + r, 0);
  const avg = Number((sum / count).toFixed(2));
  const bayesianScore = Number(
    ((confidenceWeight * priorMean + sum) / (confidenceWeight + count)).toFixed(4)
  );
  return { avg, bayesianScore, count };
}

function parseSignalDateMs(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Date-only strings like "2026-12-09" should represent noon UTC to avoid negative day skew on today
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T12:00:00Z` : trimmed;
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Calcula el puntaje de tendencia en tiempo real (`nowMs = Date.now()`) combinando:
 * - Reseñas recientes con decaimiento exponencial continuo (vida media: 14 días).
 * - Señales de tráfico real (visitas a ficha y clics en "Cómo llegar") con amortiguación logarítmica anti-spam.
 */
export function computeTrendingScore(
  reviews: ReviewSignal[],
  interactions: InteractionSignal[] = [],
  nowMs: number = Date.now()
): {
  hotScore: number;
  recentReviews: number;
  recentViews: number;
  recentMapClicks: number;
} {
  let reviewPoints = 0;
  let recentReviews = 0;

  for (const r of reviews) {
    const ts = parseSignalDateMs(r.created_at) ?? parseSignalDateMs(r.fecha_visita);
    if (ts === null) continue;
    const ageDays = Math.max(0, (nowMs - ts) / MS_PER_DAY);
    if (ageDays > MAX_TRENDING_AGE_DAYS) continue;
    const decay = Math.exp(-DECAY_LAMBDA * ageDays);
    reviewPoints += r.rating * 2 * decay;
    if (ageDays <= 30) recentReviews += 1;
  }

  let weightedInteractions = 0;
  let recentViews = 0;
  let recentMapClicks = 0;

  for (const ev of interactions) {
    const ts = parseSignalDateMs(ev.created_at);
    if (ts === null) continue;
    const ageDays = Math.max(0, (nowMs - ts) / MS_PER_DAY);
    if (ageDays > 30) continue;
    const decay = Math.exp(-DECAY_LAMBDA * ageDays);
    const weight = ev.tipo === "map_click" ? 1.5 : 0.35;
    weightedInteractions += weight * decay;
    if (ev.tipo === "map_click") recentMapClicks += 1;
    else recentViews += 1;
  }

  // Logarithmic cap prevents page-refresh spam from outweighing genuine 5-star reviews
  const engagementPoints = weightedInteractions > 0 ? 6 * Math.log1p(weightedInteractions) : 0;
  const hotScore = Number((reviewPoints + engagementPoints).toFixed(2));

  return {
    hotScore,
    recentReviews,
    recentViews,
    recentMapClicks,
  };
}

export interface RankableItem {
  nombre: string;
  promedio_rating: number | null;
  total_resenas: number;
  bayesian_score?: number;
  hot_score?: number;
  destacado?: boolean;
}

export function sortHistoricRanking<T extends RankableItem>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aHas = a.total_resenas > 0 ? 1 : 0;
    const bHas = b.total_resenas > 0 ? 1 : 0;
    if (bHas !== aHas) return bHas - aHas;

    const bBayes = b.bayesian_score ?? b.promedio_rating ?? 0;
    const aBayes = a.bayesian_score ?? a.promedio_rating ?? 0;
    if (bBayes !== aBayes) return bBayes - aBayes;

    const bRating = b.promedio_rating ?? 0;
    const aRating = a.promedio_rating ?? 0;
    if (bRating !== aRating) return bRating - aRating;

    if (b.total_resenas !== a.total_resenas) return b.total_resenas - a.total_resenas;
    if (!!b.destacado !== !!a.destacado) return b.destacado ? 1 : -1;
    return a.nombre.localeCompare(b.nombre, "es");
  });
}

export function sortTrendingRanking<T extends RankableItem>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const bHot = b.hot_score ?? 0;
    const aHot = a.hot_score ?? 0;
    if (bHot !== aHot) return bHot - aHot;

    const bBayes = b.bayesian_score ?? b.promedio_rating ?? 0;
    const aBayes = a.bayesian_score ?? a.promedio_rating ?? 0;
    if (bBayes !== aBayes) return bBayes - aBayes;

    if (b.total_resenas !== a.total_resenas) return b.total_resenas - a.total_resenas;
    if (!!b.destacado !== !!a.destacado) return b.destacado ? 1 : -1;
    return a.nombre.localeCompare(b.nombre, "es");
  });
}
