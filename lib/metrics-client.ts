export function trackInteraction(payload: {
  tipo: "view" | "map_click";
  entidad_tipo: "plato" | "lugar" | "especialidad";
  plato_id?: number | null;
  lugar_id?: number | null;
  especialidad_nombre?: string | null;
}): void {
  if (typeof window === "undefined") return;
  try {
    void fetch("/api/metrics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Telemetry must never interrupt user interactions
  }
}

export function trackSessionView(
  key: string,
  payload: Parameters<typeof trackInteraction>[0]
): void {
  if (typeof window === "undefined") return;
  try {
    const storageKey = `gastro_viewed_${key}`;
    if (window.sessionStorage.getItem(storageKey)) return;
    window.sessionStorage.setItem(storageKey, "1");
  } catch {
    // Ignore storage restriction errors
  }
  trackInteraction(payload);
}
