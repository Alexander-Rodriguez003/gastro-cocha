import { describe, expect, it } from "vitest";
import {
  computeGlobalPriorMean,
  computeBayesianRating,
  computeTrendingScore,
  sortHistoricRanking,
  sortTrendingRanking,
} from "@/lib/ranking";

describe("lib/ranking", () => {
  it("no asigna calificaciones ficticias a platos sin reseñas y aplica suavizado bayesiano", () => {
    expect(computeBayesianRating([], 4.2)).toEqual({
      avg: null,
      bayesianScore: 0,
      count: 0,
    });

    const oneFiveStar = computeBayesianRating([5], 4.2, 3);
    const twentyGood = computeBayesianRating(Array(20).fill(4.8), 4.2, 3);
    expect(twentyGood.bayesianScore).toBeGreaterThan(oneFiveStar.bayesianScore);
    expect(oneFiveStar.avg).toBe(5);
    expect(twentyGood.avg).toBe(4.8);
  });

  it("calcula el prior global dentro de los límites esperados", () => {
    expect(computeGlobalPriorMean([5, 5], 4.2)).toBe(4.2);
    expect(computeGlobalPriorMean([5, 5, 5, 5])).toBe(4.7);
    expect(computeGlobalPriorMean([1, 1, 1, 2])).toBe(3.4);
  });

  it("calcula tendencia en tiempo real con decaimiento exponencial e interacciones", () => {
    const now = Date.parse("2026-12-10T12:00:00Z");

    const freshTrend = computeTrendingScore(
      [{ rating: 5, created_at: "2026-12-09T12:00:00Z" }],
      [],
      now
    );
    const oldTrend = computeTrendingScore(
      [{ rating: 5, created_at: "2026-10-20T12:00:00Z" }],
      [],
      now
    );
    const expiredTrend = computeTrendingScore(
      [{ rating: 5, created_at: "2026-06-01T12:00:00Z" }],
      [],
      now
    );

    expect(freshTrend.hotScore).toBeGreaterThan(oldTrend.hotScore);
    expect(oldTrend.hotScore).toBeGreaterThan(0);
    expect(expiredTrend.hotScore).toBe(0);

    // Engagement signals contribute without eclipsing strong recent reviews
    const withViews = computeTrendingScore(
      [],
      [
        { tipo: "view", created_at: "2026-12-10T10:00:00Z" },
        { tipo: "map_click", created_at: "2026-12-10T11:00:00Z" },
      ],
      now
    );
    expect(withViews.hotScore).toBeGreaterThan(0);
    expect(withViews.recentViews).toBe(1);
    expect(withViews.recentMapClicks).toBe(1);
  });

  it("ordena correctamente Historial de Oro y En Tendencia dejando sin reseñas al final", () => {
    const items = [
      { nombre: "Sin reseñas", promedio_rating: null, total_resenas: 0, bayesian_score: 0, hot_score: 0, destacado: true },
      { nombre: "1 reseña de 5", promedio_rating: 5, total_resenas: 1, bayesian_score: 4.4, hot_score: 8, destacado: false },
      { nombre: "20 reseñas de 4.8", promedio_rating: 4.8, total_resenas: 20, bayesian_score: 4.72, hot_score: 14, destacado: true },
    ];

    const historic = sortHistoricRanking(items);
    expect(historic.map((i) => i.nombre)).toEqual([
      "20 reseñas de 4.8",
      "1 reseña de 5",
      "Sin reseñas",
    ]);

    const trending = sortTrendingRanking(items);
    expect(trending[0].nombre).toBe("20 reseñas de 4.8");
    expect(trending[2].nombre).toBe("Sin reseñas");
  });
});
