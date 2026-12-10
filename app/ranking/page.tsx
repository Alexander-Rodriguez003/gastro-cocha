import type { Metadata } from "next";
import { getRankingGlobal, getTrendingGlobal } from "@/lib/data";
import { PlatoCard } from "@/components/PlatoCard";
import { Trophy, Flame, Info, Sparkles, Utensils } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ranking Gastronómico",
  description: "Los platos típicos y especialidades mejor calificados y en tendencia de Cochabamba.",
};

interface Props {
  searchParams: Promise<{
    tab?: string;
    tipo?: string;
  }>;
}

export default async function RankingPage({ searchParams }: Props) {
  const { tab, tipo } = await searchParams;
  const activeTab = tab === "trending" ? "trending" : "general";
  const activeTipo =
    tipo === "platos" ? "platos" : tipo === "especialidades" ? "especialidades" : "todos";

  const rawItems =
    activeTab === "trending" ? await getTrendingGlobal() : await getRankingGlobal();

  const platos = rawItems.filter((item) => {
    if (activeTipo === "platos") return !item.es_especialidad;
    if (activeTipo === "especialidades") return Boolean(item.es_especialidad);
    return true;
  });

  const buildHref = (nextTab: string, nextTipo: string) =>
    `/ranking?tab=${nextTab}&tipo=${nextTipo}`;

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: "2.5rem 1.5rem 4rem" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem", marginBottom: "1.5rem" }}>
        <div>
          <h1 style={{ fontFamily: "var(--font-serif)", fontWeight: 800, fontSize: "clamp(1.85rem, 4vw, 2.5rem)", display: "flex", alignItems: "center", gap: 10, color: "var(--color-ink)" }}>
            <Trophy size={28} color="var(--color-amber)" /> Ranking Gastronómico
          </h1>
          <p style={{ color: "var(--color-muted)", marginTop: "0.35rem", fontSize: "0.95rem" }}>
            {activeTab === "trending"
              ? "Platos típicos y especialidades de la casa con mayor actividad reciente"
              : "Los platos y especialidades mejor valorados por reseñas reales en Cochabamba"}
          </p>
        </div>
      </div>

      {/* Main Tabs + Type Filter Pills */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem", marginBottom: "1.25rem" }}>
        <div className="tab-bar">
          <Link
            href={buildHref("general", activeTipo)}
            className={`tab-btn ${activeTab === "general" ? "tab-btn-active" : ""}`}
          >
            <Trophy size={15} /> Historial de Oro
          </Link>
          <Link
            href={buildHref("trending", activeTipo)}
            className={`tab-btn ${activeTab === "trending" ? "tab-btn-active" : ""}`}
          >
            <Flame size={15} fill={activeTab === "trending" ? "var(--color-amber)" : "none"} /> En Tendencia
          </Link>
        </div>

        <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", alignItems: "center" }}>
          <Link
            href={buildHref(activeTab, "todos")}
            style={{
              padding: "0.42rem 0.9rem",
              borderRadius: "var(--radius-pill)",
              fontSize: "0.8rem",
              fontWeight: 600,
              textDecoration: "none",
              border: activeTipo === "todos" ? "1px solid var(--color-ink)" : "1px solid var(--color-border)",
              background: activeTipo === "todos" ? "var(--color-ink)" : "var(--color-bg-card)",
              color: activeTipo === "todos" ? "var(--color-cream)" : "var(--color-muted)",
            }}
          >
            Todos ({rawItems.length})
          </Link>
          <Link
            href={buildHref(activeTab, "platos")}
            style={{
              padding: "0.42rem 0.9rem",
              borderRadius: "var(--radius-pill)",
              fontSize: "0.8rem",
              fontWeight: 600,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              border: activeTipo === "platos" ? "1px solid var(--color-ink)" : "1px solid var(--color-border)",
              background: activeTipo === "platos" ? "var(--color-ink)" : "var(--color-bg-card)",
              color: activeTipo === "platos" ? "var(--color-cream)" : "var(--color-muted)",
            }}
          >
            <Utensils size={13} /> Platos Típicos
          </Link>
          <Link
            href={buildHref(activeTab, "especialidades")}
            style={{
              padding: "0.42rem 0.9rem",
              borderRadius: "var(--radius-pill)",
              fontSize: "0.8rem",
              fontWeight: 600,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              border: activeTipo === "especialidades" ? "1px solid var(--color-forest)" : "1px solid var(--color-border)",
              background: activeTipo === "especialidades" ? "var(--color-forest)" : "var(--color-bg-card)",
              color: activeTipo === "especialidades" ? "#FFFFFF" : "var(--color-muted)",
            }}
          >
            <Sparkles size={13} /> Especialidades de la Casa
          </Link>
        </div>
      </div>

      {/* Transparent algorithm / demo explanation */}
      <div
        style={{
          marginBottom: "1.75rem",
          padding: "0.85rem 1.1rem",
          borderRadius: "var(--radius-md)",
          background: "var(--color-cream)",
          border: "1px solid var(--color-border)",
          display: "flex",
          alignItems: "flex-start",
          gap: "0.65rem",
          fontSize: "0.82rem",
          color: "var(--color-muted)",
          lineHeight: 1.5,
        }}
      >
        <Info size={16} color="var(--color-amber)" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          {activeTab === "trending" ? (
            <span>
              <strong style={{ color: "var(--color-ink)" }}>Cómo funciona En Tendencia:</strong>{" "}
              combina reseñas recientes (decaimiento continuo con vida media de 14 días) más visitas a fichas y clics en &ldquo;Cómo llegar&rdquo;. La instalación de demostración incluye actividad de ejemplo.
            </span>
          ) : (
            <span>
              <strong style={{ color: "var(--color-ink)" }}>Cómo funciona Historial de Oro:</strong>{" "}
              ordena por promedio bayesiano ponderado de reseñas aprobadas para equilibrar calidad y cantidad de opiniones; los platos sin reseñas aparecen después sin calificación ficticia.
            </span>
          )}
        </div>
      </div>

      {platos.length === 0 ? (
        <div style={{ padding: "4rem 2rem", textAlign: "center", border: "1px dashed var(--color-border)", borderRadius: "var(--radius-lg)", color: "var(--color-muted)" }}>
          No hay platos ni especialidades que cumplan este filtro en este momento.
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "1.25rem" }}>
          {platos.map((plato, i) => (
            <div key={`${plato.es_especialidad ? "esp" : "plato"}-${plato.id}`} style={{ position: "relative" }}>
              {/* Rank badges only in historic view for items with real reviews */}
              {activeTab === "general" && i < 3 && plato.total_resenas > 0 && (
                <div style={{
                  position: "absolute", top: 12, left: 12, zIndex: 3,
                  width: 30, height: 30, borderRadius: "50%",
                  background: i === 0 ? "#B78103" : i === 1 ? "#6B7280" : "#9A4D1E",
                  border: "2px solid #FFFFFF",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontWeight: 800, fontSize: "0.8rem", color: "#FFFFFF",
                  boxShadow: "var(--shadow-md)",
                }}>
                  {i + 1}
                </div>
              )}
              {/* Hot score flame badge in trending view */}
              {activeTab === "trending" && (
                <div style={{
                  position: "absolute", top: 12, left: 12, zIndex: 3,
                  background: "rgba(26, 23, 20, 0.85)", backdropFilter: "blur(4px)",
                  color: "#FFFFFF", padding: "0.25rem 0.6rem", borderRadius: "var(--radius-pill)",
                  fontSize: "0.7rem", fontWeight: 700, display: "flex", alignItems: "center", gap: 4
                }}>
                  <Flame size={12} fill="var(--color-amber)" color="var(--color-amber)" />{" "}
                  {plato.hot_score > 0 ? `${plato.hot_score.toFixed(1)} pts` : "Nuevo"}
                </div>
              )}
              <PlatoCard plato={plato} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
