"use client";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { ChevronLeft, Search, MapPin, Eye, EyeOff, ExternalLink, Edit, Trash2, Plus, X, Mail, Utensils } from "lucide-react";
import { PROVINCIAS } from "@/lib/seed-data";
import { ImageUpload } from "@/components/ImageUpload";
import { GoogleMapsInput } from "@/components/GoogleMapsInput";
import { buildGoogleMapsHref } from "@/lib/maps";

interface LugarRow {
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

interface PlatoOption {
  id: number;
  nombre: string;
}

type EditableLugar = Omit<LugarRow, "lat" | "lng"> & { lat: number | null; lng: number | null };

export default function AdminLugaresPage() {
  const [search, setSearch] = useState("");
  const [lugares, setLugares] = useState<LugarRow[]>([]);
  const [allPlatos, setAllPlatos] = useState<PlatoOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [modalError, setModalError] = useState("");
  const [editingLugar, setEditingLugar] = useState<EditableLugar | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadLugares = useCallback(async () => {
    try {
      const [lugaresRes, platosRes] = await Promise.all([
        fetch("/api/admin/lugares", { cache: "no-store" }),
        fetch("/api/admin/platos", { cache: "no-store" }),
      ]);
      const data = await lugaresRes.json();
      if (lugaresRes.ok && data.success) {
        setLugares(data.lugares);
        setListError("");
      } else {
        setListError(data.error || "No se pudieron cargar los locales.");
      }

      if (platosRes.ok) {
        const pData = await platosRes.json();
        if (pData.success && Array.isArray(pData.platos)) {
          setAllPlatos(pData.platos.map((p: any) => ({ id: p.id, nombre: p.nombre })));
        }
      }
    } catch {
      setListError("Error de conexión al cargar los locales.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLugares();
  }, [loadLugares]);

  const filtered = lugares.filter((l) =>
    l.nombre.toLowerCase().includes(search.toLowerCase())
  );

  const patchLugar = async (id: number, patch: Record<string, unknown>) => {
    const res = await fetch("/api/admin/lugares", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update", id, ...patch }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || "Error al guardar");
  };

  const toggleActivo = async (lugar: LugarRow) => {
    try {
      await patchLugar(lugar.id, { activo: !lugar.activo });
      setLugares((prev) => prev.map((l) => (l.id === lugar.id ? { ...l, activo: !l.activo } : l)));
    } catch (e: any) {
      alert(e.message || "No se pudo actualizar.");
    }
  };

  const handleDelete = async (lugar: LugarRow) => {
    if (!confirm(`¿Eliminar "${lugar.nombre}"? Se borrarán también sus reseñas y vínculos.`)) return;
    try {
      const res = await fetch("/api/admin/lugares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: lugar.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "No se pudo eliminar.");
      setLugares((prev) => prev.filter((l) => l.id !== lugar.id));
    } catch (e: any) {
      alert(e.message || "No se pudo eliminar.");
    }
  };

  const handleEditClick = (lugar: LugarRow) => {
    setIsNew(false);
    setModalError("");
    setEditingLugar({ ...lugar, plato_ids: [...(lugar.plato_ids || [])] });
  };

  const handleCreateLugar = () => {
    setIsNew(true);
    setModalError("");
    setEditingLugar({
      id: 0,
      nombre: "",
      slug: "",
      provincia_slug: "cercado",
      direccion: "",
      telefono: "",
      descripcion: "",
      email_propietario: "",
      nombre_propietario: "",
      lat: -17.3895,
      lng: -66.1568,
      google_maps_url: "",
      activo: true,
      aprobado: true,
      imagen_url: null,
      plato_ids: [],
    });
  };

  const togglePlatoInLugar = (platoId: number) => {
    setEditingLugar((prev) => {
      if (!prev) return prev;
      const exists = prev.plato_ids.includes(platoId);
      return {
        ...prev,
        plato_ids: exists
          ? prev.plato_ids.filter((id) => id !== platoId)
          : [...prev.plato_ids, platoId],
      };
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLugar) return;
    setModalError("");
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        action: isNew ? "create" : "update",
        nombre: editingLugar.nombre,
        provincia_slug: editingLugar.provincia_slug,
        direccion: editingLugar.direccion,
        telefono: editingLugar.telefono,
        descripcion: editingLugar.descripcion,
        nombre_propietario: editingLugar.nombre_propietario,
        email_propietario: editingLugar.email_propietario,
        lat: editingLugar.lat,
        lng: editingLugar.lng,
        google_maps_url: editingLugar.google_maps_url || null,
        activo: editingLugar.activo,
        aprobado: editingLugar.aprobado,
        imagen_url: editingLugar.imagen_url,
        plato_ids: editingLugar.plato_ids,
      };
      if (!isNew) payload.id = editingLugar.id;

      const res = await fetch("/api/admin/lugares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Error al guardar el local.");

      setEditingLugar(null);
      await loadLugares();
    } catch (e: any) {
      setModalError(e.message || "Error al guardar el local.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: "2rem 1.5rem" }}>
      <Link href="/admin" style={{ display: "flex", alignItems: "center", gap: 4, color: "var(--color-text-muted)", textDecoration: "none", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
        <ChevronLeft size={16} /> Panel Admin
      </Link>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
        <h1 style={{ fontFamily: "var(--font-serif)", fontWeight: 800, fontSize: "1.75rem", color: "var(--color-ink)" }}>
          Gestionar Lugares ({filtered.length})
        </h1>
        <button onClick={handleCreateLugar} className="btn-primary" style={{ fontSize: "0.85rem", display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Plus size={16} /> Nuevo Local
        </button>
      </div>

      <div style={{ position: "relative", marginBottom: "1.25rem" }}>
        <Search size={18} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--color-text-muted)" }} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar locales..."
          style={{ width: "100%", padding: "0.65rem 0.9rem 0.65rem 2.5rem", borderRadius: 12, border: "1px solid var(--color-border)", background: "var(--color-bg-card)", fontSize: "0.9rem", outline: "none" }}
        />
      </div>

      {listError && (
        <div style={{ background: "var(--color-danger-bg)", color: "var(--color-danger)", padding: "0.75rem 1rem", borderRadius: 12, marginBottom: "1rem", fontSize: "0.85rem" }}>
          {listError}
        </div>
      )}

      {loading ? (
        <p style={{ color: "var(--color-text-muted)" }}>Cargando locales...</p>
      ) : (
        <div style={{ display: "grid", gap: "0.75rem" }}>
          {filtered.map((lugar) => (
            <div key={lugar.id} className="card" style={{ padding: "1rem 1.25rem", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontFamily: "var(--font-serif)", fontWeight: 700, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  {lugar.nombre}
                  {lugar.aprobado && (
                    <span style={{ background: "var(--color-surface-green)", color: "var(--color-secondary-dark)", padding: "2px 8px", borderRadius: 999, fontSize: "0.7rem", fontWeight: 600 }}>
                      Aprobado
                    </span>
                  )}
                  {!lugar.activo && (
                    <span style={{ background: "var(--color-border)", color: "var(--color-text-muted)", padding: "2px 8px", borderRadius: 999, fontSize: "0.7rem", fontWeight: 600 }}>
                      Inactivo
                    </span>
                  )}
                </div>
                <div style={{ color: "var(--color-text-muted)", fontSize: "0.8rem", marginTop: 2 }}>
                  <MapPin size={12} style={{ display: "inline", verticalAlign: "middle" }} /> {lugar.direccion || "Sin dirección"} — <span style={{ textTransform: "capitalize", fontWeight: 600 }}>{lugar.provincia_slug.replace(/-/g, " ")}</span>
                </div>
                {lugar.telefono && (
                  <div style={{ color: "var(--color-text-muted)", fontSize: "0.8rem" }}>📞 {lugar.telefono}</div>
                )}
                {lugar.email_propietario && (
                  <div style={{ color: "var(--color-text-muted)", fontSize: "0.78rem", display: "flex", alignItems: "center", gap: 4 }}>
                    <Mail size={12} /> {lugar.email_propietario}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                <a
                  href={buildGoogleMapsHref(lugar)}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "var(--color-primary)", fontSize: "0.8rem", display: "flex", alignItems: "center", gap: 3, textDecoration: "none" }}
                >
                  <ExternalLink size={14} /> {lugar.google_maps_url ? "Maps (link)" : "Ver mapa"}
                </a>
                <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                  <button onClick={() => handleEditClick(lugar)} style={{ background: "none", border: "none", cursor: "pointer", padding: 4 }} title="Editar">
                    <Edit size={16} color="var(--color-primary)" />
                  </button>
                  <button onClick={() => toggleActivo(lugar)} style={{ background: "none", border: "none", cursor: "pointer", padding: 4 }} title={lugar.activo ? "Desactivar" : "Activar"}>
                    {lugar.activo ? <Eye size={18} color="var(--color-secondary)" /> : <EyeOff size={18} color="var(--color-text-muted)" />}
                  </button>
                  <button onClick={() => handleDelete(lugar)} style={{ background: "none", border: "none", cursor: "pointer", padding: 4 }} title="Eliminar">
                    <Trash2 size={16} color="#EF4444" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {editingLugar && (
        <div style={{
          position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh",
          backgroundColor: "rgba(0, 0, 0, 0.4)", zIndex: 9999, display: "flex",
          alignItems: "center", justifyContent: "center", padding: "1.5rem"
        }}>
          <div style={{
            background: "var(--color-bg-card)", borderRadius: 16, border: "1px solid var(--color-border)",
            width: "100%", maxWidth: 620, boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)",
            overflow: "hidden", display: "flex", flexDirection: "column"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1.25rem 1.5rem", borderBottom: "1px solid var(--color-border)", background: "color-mix(in srgb, var(--color-primary) 4%, transparent)" }}>
              <h3 style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: "1.15rem", color: "var(--color-primary-dark)" }}>
                {isNew ? "➕ Nuevo Local" : "✏️ Editar Información de Local"}
              </h3>
              <button onClick={() => setEditingLugar(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-muted)", padding: 4 }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ padding: "1.5rem", display: "flex", flexDirection: "column", gap: "0.95rem", overflowY: "auto", maxHeight: "82vh" }}>
              <ImageUpload
                label="Fotografía del local"
                currentUrl={editingLugar.imagen_url || ""}
                onUrlChange={(url) =>
                  setEditingLugar((prev) => (prev ? { ...prev, imagen_url: url || null } : prev))
                }
                placeholder="https://ejemplo.com/foto-restaurante.jpg"
                compact
              />

              <div className="responsive-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <label style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--color-text-muted)" }}>Nombre del Local *</label>
                  <input
                    type="text"
                    required
                    value={editingLugar.nombre}
                    onChange={(e) => setEditingLugar({ ...editingLugar, nombre: e.target.value })}
                    className="input-editorial"
                    style={{ padding: "0.52rem 0.75rem", fontSize: "0.88rem" }}
                  />
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <label style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--color-text-muted)" }}>Provincia</label>
                  <select
                    value={editingLugar.provincia_slug}
                    onChange={(e) => setEditingLugar({ ...editingLugar, provincia_slug: e.target.value })}
                    className="input-editorial"
                    style={{ padding: "0.52rem 0.75rem", fontSize: "0.88rem", cursor: "pointer" }}
                  >
                    {PROVINCIAS.map((p) => (
                      <option key={p.slug} value={p.slug}>{p.nombre}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="responsive-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <label style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--color-text-muted)" }}>Dirección *</label>
                  <input
                    type="text"
                    required
                    value={editingLugar.direccion || ""}
                    onChange={(e) => setEditingLugar({ ...editingLugar, direccion: e.target.value })}
                    className="input-editorial"
                    style={{ padding: "0.52rem 0.75rem", fontSize: "0.88rem" }}
                  />
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <label style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--color-text-muted)" }}>Teléfono de Contacto</label>
                  <input
                    type="text"
                    value={editingLugar.telefono || ""}
                    onChange={(e) => setEditingLugar({ ...editingLugar, telefono: e.target.value })}
                    className="input-editorial"
                    style={{ padding: "0.52rem 0.75rem", fontSize: "0.88rem" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <label style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--color-text-muted)" }}>Descripción del local</label>
                <textarea
                  rows={2}
                  value={editingLugar.descripcion || ""}
                  onChange={(e) => setEditingLugar({ ...editingLugar, descripcion: e.target.value })}
                  placeholder="Historia, ambiente, horarios o detalles que destacan al local..."
                  className="input-editorial"
                  style={{ padding: "0.52rem 0.75rem", fontSize: "0.86rem", resize: "vertical" }}
                />
              </div>

              <div className="responsive-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <label style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--color-text-muted)" }}>Nombre del propietario</label>
                  <input
                    type="text"
                    value={editingLugar.nombre_propietario || ""}
                    onChange={(e) => setEditingLugar({ ...editingLugar, nombre_propietario: e.target.value })}
                    placeholder="Opcional"
                    className="input-editorial"
                    style={{ padding: "0.52rem 0.75rem", fontSize: "0.86rem" }}
                  />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <label style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--color-text-muted)" }}>Email del propietario (para /owner)</label>
                  <input
                    type="email"
                    value={editingLugar.email_propietario || ""}
                    onChange={(e) => setEditingLugar({ ...editingLugar, email_propietario: e.target.value })}
                    placeholder="dueno@negocio.bo"
                    className="input-editorial"
                    style={{ padding: "0.52rem 0.75rem", fontSize: "0.86rem" }}
                  />
                </div>
              </div>

              <GoogleMapsInput
                googleMapsUrl={editingLugar.google_maps_url || ""}
                lat={editingLugar.lat}
                lng={editingLugar.lng}
                requireCoords
                onChange={(next) =>
                  setEditingLugar((prev) =>
                    prev
                      ? {
                          ...prev,
                          google_maps_url: next.googleMapsUrl,
                          lat: next.lat,
                          lng: next.lng,
                          provincia_slug: next.provinciaSlug || prev.provincia_slug,
                        }
                      : prev
                  )
                }
              />

              {allPlatos.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--color-text-muted)", display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <Utensils size={13} /> Platos típicos que sirve ({editingLugar.plato_ids.length} seleccionados)
                  </label>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", maxHeight: 130, overflowY: "auto", padding: "0.5rem", border: "1px solid var(--color-border)", borderRadius: "var(--radius-md)", background: "var(--color-cream)" }}>
                    {allPlatos.map((pl) => {
                      const active = editingLugar.plato_ids.includes(pl.id);
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => togglePlatoInLugar(pl.id)}
                          style={{
                            padding: "0.28rem 0.65rem",
                            borderRadius: "var(--radius-pill)",
                            fontSize: "0.74rem",
                            fontWeight: 600,
                            cursor: "pointer",
                            border: active ? "1px solid var(--color-forest)" : "1px solid var(--color-border)",
                            background: active ? "var(--color-forest)" : "var(--color-bg-card)",
                            color: active ? "#FFFFFF" : "var(--color-ink)",
                          }}
                        >
                          {active ? "✓ " : ""}{pl.nombre}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div style={{ display: "flex", gap: "1.5rem", marginTop: "0.25rem" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.85rem", cursor: "pointer", fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={editingLugar.aprobado}
                    onChange={(e) => setEditingLugar({ ...editingLugar, aprobado: e.target.checked })}
                    style={{ width: 16, height: 16, cursor: "pointer" }}
                  />
                  🟢 Aprobado
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.85rem", cursor: "pointer", fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={editingLugar.activo}
                    onChange={(e) => setEditingLugar({ ...editingLugar, activo: e.target.checked })}
                    style={{ width: 16, height: 16, cursor: "pointer" }}
                  />
                  👁️ Activo
                </label>
              </div>

              {modalError && (
                <div role="alert" style={{ background: "var(--color-danger-bg)", color: "var(--color-danger)", padding: "0.65rem 0.85rem", borderRadius: 10, fontSize: "0.82rem", fontWeight: 500 }}>
                  {modalError}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", marginTop: "0.5rem" }}>
                <button type="button" onClick={() => setEditingLugar(null)} className="btn-secondary" style={{ padding: "0.5rem 1rem", fontSize: "0.85rem" }}>
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="btn-primary" style={{ padding: "0.5rem 1rem", fontSize: "0.85rem" }}>
                  {saving ? "Guardando..." : "Guardar Cambios"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
