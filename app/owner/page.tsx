"use client";

import { useState, useEffect } from "react";
import {
  Store,
  Sparkles,
  Phone,
  MapPin,
  Plus,
  Trash2,
  Save,
  LayoutGrid,
  Check,
  Edit,
  Star,
  AlertTriangle,
} from "lucide-react";
import { ImageUpload } from "@/components/ImageUpload";
import { OptimizedImage } from "@/components/OptimizedImage";
import { GoogleMapsInput } from "@/components/GoogleMapsInput";
import { PROVINCIAS } from "@/lib/seed-data";

interface Specialty {
  id: number;
  nombre: string;
  precio: number;
  imagen_url: string | null;
  total_resenas?: number;
  promedio_rating?: number | null;
}

interface Plato {
  id: number;
  nombre: string;
  descripcion: string;
  imagen_url: string | null;
  precio_referencial?: number | null;
  pivot?: {
    precio_aproximado: number | null;
    especialidad: boolean;
    imagen_url?: string | null;
  };
}

interface Lugar {
  id: number;
  nombre: string;
  direccion: string;
  telefono: string;
  descripcion: string | null;
  imagen_url: string | null;
  lat: number;
  lng: number;
  google_maps_url?: string | null;
  slug: string;
  provincia?: { id: number; nombre: string; slug: string };
  especialidades?: Specialty[];
}

export default function OwnerDashboard() {
  const [activeTab, setActiveTab] = useState<"details" | "platos" | "specialties">("details");
  const [lugar, setLugar] = useState<Lugar | null>(null);
  const [platos, setPlatos] = useState<Plato[]>([]);
  const [allPlatos, setAllPlatos] = useState<Plato[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");

  // Details form
  const [telefono, setTelefono] = useState("");
  const [direccion, setDireccion] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [imagenUrl, setImagenUrl] = useState("");
  const [googleMapsUrl, setGoogleMapsUrl] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [provinciaSlug, setProvinciaSlug] = useState("cercado");
  const [detailsSaving, setDetailsSaving] = useState(false);
  const [detailsSuccess, setDetailsSuccess] = useState(false);

  // Add typical dish to menu
  const [assignPlatoId, setAssignPlatoId] = useState<number | "">("");
  const [assignPlatoPrecio, setAssignPlatoPrecio] = useState("");
  const [assignPlatoImagen, setAssignPlatoImagen] = useState("");
  const [assigningPlato, setAssigningPlato] = useState(false);

  // Typical plates editing states
  const [editingPlateId, setEditingPlateId] = useState<number | null>(null);
  const [platePrecio, setPlatePrecio] = useState("");
  const [plateImagen, setPlateImagen] = useState("");
  const [plateSaving, setPlateSaving] = useState(false);

  // New specialty form
  const [newSpecName, setNewSpecName] = useState("");
  const [newSpecPrecio, setNewSpecPrecio] = useState("");
  const [newSpecImagen, setNewSpecImagen] = useState("");
  const [specSaving, setSpecSaving] = useState(false);

  // Edit existing specialty states
  const [editingSpecId, setEditingSpecId] = useState<number | null>(null);
  const [editSpecName, setEditSpecName] = useState("");
  const [editSpecPrecio, setEditSpecPrecio] = useState("");
  const [editSpecImagen, setEditSpecImagen] = useState("");
  const [editSpecSaving, setEditSpecSaving] = useState(false);

  const [aiPrefillNotice, setAiPrefillNotice] = useState(false);

  const applyOwnerPrefill = (data: any, plats: Plato[]) => {
    if (!data || data.action !== "prefill_owner") return;
    if (data.tab === "details" || data.tab === "platos" || data.tab === "specialties") {
      setActiveTab(data.tab);
    }
    if (typeof data.telefono === "string" && data.telefono) setTelefono(data.telefono);
    if (typeof data.direccion === "string" && data.direccion) setDireccion(data.direccion);
    if (typeof data.descripcion === "string" && data.descripcion) setDescripcion(data.descripcion);

    if (data.plato_nombre && plats.length > 0) {
      const target = data.plato_nombre.toLowerCase();
      const found = plats.find((p) => p.nombre.toLowerCase().includes(target) || target.includes(p.nombre.toLowerCase()));
      if (found) {
        setActiveTab("platos");
        setEditingPlateId(found.id);
        setPlatePrecio(data.precio != null ? String(data.precio) : String(found.pivot?.precio_aproximado || ""));
        setPlateImagen(found.pivot?.imagen_url || "");
      }
    }

    if (data.especialidad_nombre) {
      setActiveTab("specialties");
      setNewSpecName(data.especialidad_nombre);
      if (data.especialidad_precio != null) setNewSpecPrecio(String(data.especialidad_precio));
    }

    setAiPrefillNotice(true);
    setTimeout(() => setAiPrefillNotice(false), 8000);
  };

  const fetchDetails = async () => {
    try {
      const res = await fetch("/api/owner", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.success) {
        const { lugar: lug, platos: plats } = data.details;
        setLugar(lug);
        setPlatos(plats);
        setAllPlatos(Array.isArray(data.allPlatos) ? data.allPlatos : []);
        setTelefono(lug.telefono || "");
        setDireccion(lug.direccion || "");
        setDescripcion(lug.descripcion || "");
        setImagenUrl(lug.imagen_url || "");
        setGoogleMapsUrl(lug.google_maps_url || "");
        setLat(typeof lug.lat === "number" ? lug.lat : null);
        setLng(typeof lug.lng === "number" ? lug.lng : null);
        setProvinciaSlug(lug.provincia?.slug || "cercado");

        try {
          const pending = sessionStorage.getItem("gastro_owner_prefill");
          if (pending) {
            sessionStorage.removeItem("gastro_owner_prefill");
            applyOwnerPrefill(JSON.parse(pending), plats);
          }
        } catch {}
      } else {
        setError(data.error || "No autorizado o negocio no encontrado");
      }
    } catch {
      setError("Error al cargar los datos del negocio.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, []);

  useEffect(() => {
    const handleAiAction = (e: Event) => {
      applyOwnerPrefill((e as CustomEvent).detail, platos);
    };
    window.addEventListener("gastro_action", handleAiAction);
    return () => window.removeEventListener("gastro_action", handleAiAction);
  }, [platos]);

  const handleUpdateDetails = async () => {
    if (!lugar) return;
    setActionError("");
    setDetailsSaving(true);
    setDetailsSuccess(false);

    try {
      const res = await fetch("/api/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_details",
          telefono,
          direccion,
          descripcion,
          imagen_url: imagenUrl,
          google_maps_url: googleMapsUrl,
          lat,
          lng,
          provincia_slug: provinciaSlug,
        }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setDetailsSuccess(true);
        setTimeout(() => setDetailsSuccess(false), 4000);
        await fetchDetails();
      } else {
        setActionError(data.error || "Error al actualizar la información.");
      }
    } catch {
      setActionError("Error de conexión al guardar.");
    } finally {
      setDetailsSaving(false);
    }
  };

  const handleAssignPlato = async () => {
    if (!assignPlatoId) return;
    setActionError("");
    setAssigningPlato(true);
    try {
      const chosen = allPlatos.find((p) => p.id === Number(assignPlatoId));
      const precioVal = assignPlatoPrecio !== "" ? Number(assignPlatoPrecio) : (chosen?.precio_referencial ?? 0);
      const res = await fetch("/api/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_plato",
          plato_id: Number(assignPlatoId),
          precio_aproximado: precioVal,
          imagen_url: assignPlatoImagen || null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAssignPlatoId("");
        setAssignPlatoPrecio("");
        setAssignPlatoImagen("");
        await fetchDetails();
      } else {
        setActionError(data.error || "No se pudo agregar el plato al menú.");
      }
    } catch {
      setActionError("Error de conexión al agregar el plato.");
    } finally {
      setAssigningPlato(false);
    }
  };

  const handleRemovePlato = async (platoId: number, nombre: string) => {
    if (!confirm(`¿Quitar "${nombre}" del menú de tu local?`)) return;
    setActionError("");
    try {
      const res = await fetch("/api/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove_plato", plato_id: platoId }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        await fetchDetails();
      } else {
        setActionError(data.error || "No se pudo quitar el plato.");
      }
    } catch {
      setActionError("Error de conexión.");
    }
  };

  const handleStartEditPlate = (p: Plato) => {
    setEditingPlateId(p.id);
    setPlatePrecio(String(p.pivot?.precio_aproximado || ""));
    setPlateImagen(p.pivot?.imagen_url || "");
  };

  const handleSavePlate = async (platoId: number) => {
    setActionError("");
    setPlateSaving(true);
    try {
      const res = await fetch("/api/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_plato",
          plato_id: platoId,
          precio_aproximado: Number(platePrecio || 0),
          imagen_url: plateImagen || null,
        }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setEditingPlateId(null);
        await fetchDetails();
      } else {
        setActionError(data.error || "Error al guardar cambios del plato.");
      }
    } catch {
      setActionError("Error de conexión.");
    } finally {
      setPlateSaving(false);
    }
  };

  const handleAddSpecialty = async () => {
    if (!newSpecName || !newSpecPrecio) return;
    setActionError("");
    setSpecSaving(true);

    try {
      const res = await fetch("/api/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_specialty",
          nombre: newSpecName,
          precio: Number(newSpecPrecio),
          imagen_url: newSpecImagen || null,
        }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setNewSpecName("");
        setNewSpecPrecio("");
        setNewSpecImagen("");
        await fetchDetails();
      } else {
        setActionError(data.error || "Error al añadir la especialidad.");
      }
    } catch {
      setActionError("Error de conexión.");
    } finally {
      setSpecSaving(false);
    }
  };

  const handleStartEditSpec = (spec: Specialty) => {
    setEditingSpecId(spec.id);
    setEditSpecName(spec.nombre);
    setEditSpecPrecio(String(spec.precio));
    setEditSpecImagen(spec.imagen_url || "");
  };

  const handleSaveEditSpec = async (specId: number) => {
    if (!editSpecName || !editSpecPrecio) return;
    setActionError("");
    setEditSpecSaving(true);
    try {
      const res = await fetch("/api/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_specialty",
          specialty_id: specId,
          nombre: editSpecName,
          precio: Number(editSpecPrecio),
          imagen_url: editSpecImagen || null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEditingSpecId(null);
        await fetchDetails();
      } else {
        setActionError(data.error || "Error al editar la especialidad.");
      }
    } catch {
      setActionError("Error de conexión.");
    } finally {
      setEditSpecSaving(false);
    }
  };

  const handleDeleteSpecialty = async (id: number) => {
    if (!confirm("¿Seguro que deseas eliminar esta especialidad?")) return;
    setActionError("");

    try {
      const res = await fetch("/api/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete_specialty",
          specialty_id: id,
        }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        await fetchDetails();
      } else {
        setActionError(data.error || "Error al eliminar la especialidad.");
      }
    } catch {
      setActionError("Error de conexión.");
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "50vh" }}>
        <p style={{ color: "var(--color-text-muted)" }}>Cargando portal de propietario...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ maxWidth: 600, margin: "4rem auto", padding: "2rem", textAlign: "center" }}>
        <div style={{ background: "var(--color-surface-warm)", border: "1px solid var(--color-primary)", borderRadius: "var(--radius-lg)", padding: "2rem" }}>
          <Store size={48} color="var(--color-primary)" style={{ margin: "0 auto 1rem" }} />
          <h2 style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: "1.5rem", marginBottom: "0.5rem" }}>Acceso Restringido</h2>
          <p style={{ color: "var(--color-text-muted)", fontSize: "0.95rem", marginBottom: "1.5rem" }}>{error}</p>
          <a href="/login" className="btn-primary">Iniciar Sesión</a>
        </div>
      </div>
    );
  }

  const assignedIds = new Set(platos.map((p) => p.id));
  const availableToAssign = allPlatos.filter((p) => !assignedIds.has(p.id));

  return (
    <div style={{ maxWidth: 1000, margin: "0 auto", padding: "2rem 1.5rem" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem", marginBottom: "1.75rem" }}>
        <div>
          <span className="badge badge-forest" style={{ marginBottom: "0.5rem" }}>Panel del Propietario</span>
          <h1 style={{ fontFamily: "var(--font-serif)", fontWeight: 800, fontSize: "clamp(1.75rem, 4vw, 2.25rem)", color: "var(--color-ink)", marginTop: 4 }}>
            {lugar?.nombre}
          </h1>
          <p style={{ color: "var(--color-muted)", fontSize: "0.9rem", marginTop: 4 }}>
            Administra tu ubicación exacta, menú tradicional y especialidades de la casa.
          </p>
        </div>
        <a href={`/negocio/${lugar?.slug}`} className="btn-secondary" target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.85rem", padding: "0.5rem 1.1rem" }}>
          Ver en el sitio <LayoutGrid size={15} />
        </a>
      </div>

      {aiPrefillNotice && (
        <div
          role="status"
          style={{
            background: "var(--color-amber-light)",
            border: "1px solid var(--color-amber)",
            borderRadius: "var(--radius-md)",
            padding: "0.9rem 1.15rem",
            marginBottom: "1.5rem",
            display: "flex",
            alignItems: "center",
            gap: "0.75rem",
            fontSize: "0.86rem",
            color: "var(--color-ink)",
          }}
        >
          <Sparkles size={17} color="var(--color-primary-dark)" />
          <span>
            <strong>Campos pre-rellenados por el asistente.</strong> Revisa los valores y pulsa Guardar para aplicarlos.
          </span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          style={{
            background: "var(--color-danger-bg)",
            color: "var(--color-danger)",
            border: "1px solid rgba(220, 38, 38, 0.25)",
            borderRadius: "var(--radius-md)",
            padding: "0.85rem 1.1rem",
            marginBottom: "1.5rem",
            display: "flex",
            alignItems: "center",
            gap: "0.6rem",
            fontSize: "0.86rem",
            fontWeight: 500,
          }}
        >
          <AlertTriangle size={16} style={{ flexShrink: 0 }} />
          <span>{actionError}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="tab-bar" style={{ marginBottom: "2rem" }}>
        <button
          type="button"
          onClick={() => { setActiveTab("details"); setActionError(""); }}
          className={`tab-btn ${activeTab === "details" ? "tab-btn-active" : ""}`}
        >
          Información y Ubicación
        </button>
        <button
          type="button"
          onClick={() => { setActiveTab("platos"); setActionError(""); }}
          className={`tab-btn ${activeTab === "platos" ? "tab-btn-active" : ""}`}
        >
          Menú Típico ({platos.length})
        </button>
        <button
          type="button"
          onClick={() => { setActiveTab("specialties"); setActionError(""); }}
          className={`tab-btn ${activeTab === "specialties" ? "tab-btn-active" : ""}`}
        >
          Especialidades Propias ({lugar?.especialidades?.length ?? 0})
        </button>
      </div>

      {/* Details Tab */}
      {activeTab === "details" && (
        <div className="card" style={{ padding: "1.75rem" }}>
          <h2 style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: "1.25rem", marginBottom: "1.35rem", color: "var(--color-ink)" }}>
            Editar Perfil y Ubicación del Local
          </h2>

          <div style={{ display: "grid", gap: "1.25rem" }}>
            <div className="responsive-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <label htmlFor="owner-tel" style={{ display: "block", fontSize: "0.84rem", fontWeight: 600, marginBottom: "0.35rem" }}>Teléfono Público</label>
                <div style={{ position: "relative" }}>
                  <Phone size={15} color="var(--color-muted)" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }} />
                  <input
                    id="owner-tel"
                    type="text"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    className="input-editorial"
                    style={{ paddingLeft: "2.25rem" }}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="owner-dir" style={{ display: "block", fontSize: "0.84rem", fontWeight: 600, marginBottom: "0.35rem" }}>Dirección Física</label>
                <div style={{ position: "relative" }}>
                  <MapPin size={15} color="var(--color-muted)" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }} />
                  <input
                    id="owner-dir"
                    type="text"
                    value={direccion}
                    onChange={(e) => setDireccion(e.target.value)}
                    className="input-editorial"
                    style={{ paddingLeft: "2.25rem" }}
                  />
                </div>
              </div>
            </div>

            <GoogleMapsInput
              googleMapsUrl={googleMapsUrl}
              lat={lat}
              lng={lng}
              helperText="Pega el enlace de Google Maps de tu local (incluido maps.app.goo.gl) para actualizar el pin exacto y detectar tu provincia dentro de Cochabamba."
              onChange={(next) => {
                setGoogleMapsUrl(next.googleMapsUrl);
                setLat(next.lat);
                setLng(next.lng);
                if (next.provinciaSlug) {
                  setProvinciaSlug(next.provinciaSlug);
                }
              }}
            />

            <div>
              <label htmlFor="owner-prov" style={{ display: "block", fontSize: "0.84rem", fontWeight: 600, marginBottom: "0.35rem" }}>
                Provincia en Cochabamba
              </label>
              <select
                id="owner-prov"
                value={provinciaSlug}
                onChange={(e) => setProvinciaSlug(e.target.value)}
                className="input-editorial"
                style={{ cursor: "pointer", maxWidth: 340 }}
              >
                {PROVINCIAS.map((p) => (
                  <option key={p.slug} value={p.slug}>{p.nombre}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="owner-desc" style={{ display: "block", fontSize: "0.84rem", fontWeight: 600, marginBottom: "0.35rem" }}>Descripción del Local</label>
              <textarea
                id="owner-desc"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Cuéntale a tus comensales sobre tu historia, ambiente o platillos estrella."
                rows={4}
                className="input-editorial"
                style={{ resize: "vertical" }}
              />
            </div>

            <ImageUpload
              label="Imagen de Portada"
              currentUrl={imagenUrl}
              onUrlChange={setImagenUrl}
            />

            {detailsSuccess && (
              <div role="status" style={{ background: "var(--color-surface-green)", color: "var(--color-secondary-dark)", padding: "0.75rem", borderRadius: "var(--radius-md)", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: 6 }}>
                <Check size={16} /> Perfil y ubicación actualizados exitosamente.
              </div>
            )}

            <div>
              <button onClick={handleUpdateDetails} disabled={detailsSaving} className="btn-primary">
                <Save size={15} /> {detailsSaving ? "Guardando..." : "Guardar Cambios"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Platos Tab */}
      {activeTab === "platos" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
          {/* Assign new typical dish */}
          <div className="card" style={{ padding: "1.35rem 1.5rem" }}>
            <h2 style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: "1.18rem", marginBottom: "0.35rem", color: "var(--color-ink)", display: "flex", alignItems: "center", gap: 7 }}>
              <Plus size={18} color="var(--color-amber)" /> Agregar Plato Típico al Menú
            </h2>
            <p style={{ color: "var(--color-muted)", fontSize: "0.84rem", marginBottom: "1rem" }}>
              Vincula platos tradicionales del catálogo de Cochabamba que sirves en tu local para aparecer en búsquedas y mapa.
            </p>

            {availableToAssign.length > 0 ? (
              <div style={{ display: "grid", gap: "0.85rem" }}>
                <div className="responsive-2col" style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: "0.75rem" }}>
                  <div>
                    <label htmlFor="assign-plato-select" style={{ display: "block", fontSize: "0.78rem", fontWeight: 600, marginBottom: "0.25rem" }}>
                      Plato típico
                    </label>
                    <select
                      id="assign-plato-select"
                      value={assignPlatoId}
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : "";
                        setAssignPlatoId(val);
                        if (val) {
                          const found = availableToAssign.find((p) => p.id === val);
                          if (found?.precio_referencial) {
                            setAssignPlatoPrecio(String(found.precio_referencial));
                          }
                        }
                      }}
                      className="input-editorial"
                      style={{ cursor: "pointer" }}
                    >
                      <option value="">Selecciona un plato tradicional...</option>
                      {availableToAssign.map((p) => (
                        <option key={p.id} value={p.id}>{p.nombre}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="assign-plato-precio" style={{ display: "block", fontSize: "0.78rem", fontWeight: 600, marginBottom: "0.25rem" }}>
                      Precio en tu local (Bs)
                    </label>
                    <input
                      id="assign-plato-precio"
                      type="number"
                      min={0}
                      value={assignPlatoPrecio}
                      onChange={(e) => setAssignPlatoPrecio(e.target.value)}
                      placeholder="Ej: 25"
                      className="input-editorial"
                    />
                  </div>
                </div>

                <ImageUpload
                  label="Foto propia del plato (opcional)"
                  currentUrl={assignPlatoImagen}
                  onUrlChange={setAssignPlatoImagen}
                  compact
                />

                <div>
                  <button
                    type="button"
                    onClick={handleAssignPlato}
                    disabled={!assignPlatoId || assigningPlato}
                    className="btn-primary"
                    style={{ fontSize: "0.84rem", padding: "0.55rem 1.1rem" }}
                  >
                    <Plus size={15} /> {assigningPlato ? "Agregando..." : "Agregar al Menú"}
                  </button>
                </div>
              </div>
            ) : (
              <p style={{ fontSize: "0.84rem", color: "var(--color-forest)", fontWeight: 600 }}>
                Tu local ya tiene vinculados todos los platos típicos activos del catálogo.
              </p>
            )}
          </div>

          {/* Assigned typical dishes */}
          <div>
            <h2 style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: "1.3rem", marginBottom: "0.4rem", color: "var(--color-ink)" }}>
              Tu Menú Típico Actual
            </h2>
            <p style={{ color: "var(--color-muted)", fontSize: "0.86rem", marginBottom: "1.25rem" }}>
              Personaliza precios reales, sube tus propias fotos o quita platos que ya no prepares.
            </p>

            {platos.length === 0 ? (
              <div className="card" style={{ padding: "2rem", textAlign: "center", color: "var(--color-muted)" }}>
                Aún no tienes platos típicos vinculados. Agrega uno arriba para aparecer en el catálogo del plato.
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: "1rem" }}>
                {platos.map((plato) => (
                  <div key={plato.id} className="card" style={{ padding: "1.25rem", display: "flex", gap: "1rem", flexDirection: "column" }}>
                    <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
                      <OptimizedImage
                        src={plato.pivot?.imagen_url || plato.imagen_url}
                        alt={plato.nombre}
                        width={68}
                        height={68}
                        style={{ width: 68, height: 68, borderRadius: "var(--radius-md)", objectFit: "cover", background: "var(--color-amber-light)", flexShrink: 0 }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <h3 style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: "1.05rem", color: "var(--color-ink)" }}>{plato.nombre}</h3>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
                          <span style={{ fontSize: "0.8rem", color: "var(--color-muted)" }}>
                            Precio: <strong>{plato.pivot?.precio_aproximado ? `${plato.pivot.precio_aproximado} Bs` : "No definido"}</strong>
                          </span>
                          {plato.pivot?.imagen_url && (
                            <span className="badge badge-forest" style={{ fontSize: "0.6rem", padding: "0.15rem 0.45rem" }}>
                              Foto propia
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {editingPlateId === plato.id ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", borderTop: "1px solid var(--color-border)", paddingTop: "0.75rem" }}>
                        <div>
                          <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "0.25rem" }}>Precio (Bs)</label>
                          <input
                            type="number"
                            min={0}
                            value={platePrecio}
                            onChange={(e) => setPlatePrecio(e.target.value)}
                            placeholder="Ej: 20"
                            className="input-editorial"
                            style={{ padding: "0.45rem 0.65rem", fontSize: "0.82rem" }}
                          />
                        </div>
                        <ImageUpload label="Foto de tu plato" currentUrl={plateImagen} onUrlChange={setPlateImagen} compact />
                        <div style={{ display: "flex", gap: "0.5rem", marginTop: 4 }}>
                          <button onClick={() => handleSavePlate(plato.id)} disabled={plateSaving} className="btn-primary" style={{ padding: "0.45rem 1rem", fontSize: "0.8rem" }}>
                            {plateSaving ? "Guardando..." : "Guardar"}
                          </button>
                          <button onClick={() => setEditingPlateId(null)} className="btn-secondary" style={{ padding: "0.45rem 1rem", fontSize: "0.8rem" }}>
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: "flex", gap: "0.5rem" }}>
                        <button onClick={() => handleStartEditPlate(plato)} className="btn-secondary" style={{ flex: 1, padding: "0.45rem", fontSize: "0.8rem", justifyContent: "center" }}>
                          Editar Precio / Foto
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemovePlato(plato.id, plato.nombre)}
                          title={`Quitar ${plato.nombre}`}
                          aria-label={`Quitar ${plato.nombre}`}
                          style={{
                            padding: "0.45rem 0.7rem",
                            borderRadius: "var(--radius-pill)",
                            border: "1px solid rgba(220,38,38,0.28)",
                            background: "var(--color-danger-bg)",
                            color: "var(--color-danger)",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Specialties Tab */}
      {activeTab === "specialties" && (
        <div className="responsive-2col" style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: "2rem", alignItems: "start" }}>

          {/* List */}
          <div>
            <h2 style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: "1.25rem", marginBottom: "1.25rem", color: "var(--color-ink)" }}>
              Tus Especialidades Propias
            </h2>
            {(!lugar?.especialidades || lugar.especialidades.length === 0) ? (
              <div className="card" style={{ padding: "2rem", textAlign: "center" }}>
                <Sparkles size={30} color="var(--color-amber)" style={{ margin: "0 auto 0.75rem" }} />
                <p style={{ color: "var(--color-muted)", fontSize: "0.9rem" }}>
                  Aún no has registrado ninguna especialidad única para tu local.
                </p>
              </div>
            ) : (
              <div style={{ display: "grid", gap: "1rem" }}>
                {lugar.especialidades.map((spec) => (
                  <div key={spec.id} className="card" style={{ padding: "1.15rem", display: "flex", flexDirection: "column", gap: "0.9rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
                      <div style={{ display: "flex", gap: "1rem", alignItems: "center", minWidth: 0 }}>
                        <OptimizedImage
                          src={spec.imagen_url}
                          alt={spec.nombre}
                          width={64}
                          height={64}
                          style={{ width: 64, height: 64, borderRadius: "var(--radius-md)", objectFit: "cover", background: "var(--color-amber-light)", flexShrink: 0 }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <h3 style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: "1.05rem", color: "var(--color-ink)" }}>{spec.nombre}</h3>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap", marginTop: 3 }}>
                            <span style={{ fontSize: "0.82rem", color: "var(--color-muted)" }}>
                              Precio: <strong style={{ color: "var(--color-forest)" }}>{spec.precio} Bs</strong>
                            </span>
                            {(spec.total_resenas ?? 0) > 0 && spec.promedio_rating != null && (
                              <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: "0.78rem", color: "var(--color-primary-dark)", fontWeight: 600 }}>
                                <Star size={12} fill="var(--color-amber)" color="var(--color-amber)" />
                                {Number(spec.promedio_rating).toFixed(1)} ({spec.total_resenas})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <button
                          type="button"
                          onClick={() => editingSpecId === spec.id ? setEditingSpecId(null) : handleStartEditSpec(spec)}
                          aria-label={`Editar ${spec.nombre}`}
                          style={{ background: "none", border: "none", color: "var(--color-primary)", cursor: "pointer", padding: "0.45rem" }}
                          title="Editar especialidad"
                        >
                          <Edit size={17} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSpecialty(spec.id)}
                          aria-label={`Eliminar ${spec.nombre}`}
                          style={{ background: "none", border: "none", color: "var(--color-danger)", cursor: "pointer", padding: "0.45rem" }}
                          title="Eliminar especialidad"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </div>

                    {editingSpecId === spec.id && (
                      <div style={{ borderTop: "1px solid var(--color-border)", paddingTop: "0.9rem", display: "grid", gap: "0.75rem" }}>
                        <div className="responsive-2col" style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: "0.65rem" }}>
                          <div>
                            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "0.2rem" }}>Nombre</label>
                            <input
                              type="text"
                              value={editSpecName}
                              onChange={(e) => setEditSpecName(e.target.value)}
                              className="input-editorial"
                              style={{ padding: "0.45rem 0.65rem", fontSize: "0.84rem" }}
                            />
                          </div>
                          <div>
                            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "0.2rem" }}>Precio (Bs)</label>
                            <input
                              type="number"
                              min={0}
                              value={editSpecPrecio}
                              onChange={(e) => setEditSpecPrecio(e.target.value)}
                              className="input-editorial"
                              style={{ padding: "0.45rem 0.65rem", fontSize: "0.84rem" }}
                            />
                          </div>
                        </div>

                        <ImageUpload label="Imagen de especialidad" currentUrl={editSpecImagen} onUrlChange={setEditSpecImagen} compact />

                        <div style={{ display: "flex", gap: "0.5rem" }}>
                          <button
                            type="button"
                            onClick={() => handleSaveEditSpec(spec.id)}
                            disabled={editSpecSaving || !editSpecName || !editSpecPrecio}
                            className="btn-primary"
                            style={{ padding: "0.45rem 1rem", fontSize: "0.8rem" }}
                          >
                            {editSpecSaving ? "Guardando..." : "Guardar cambios"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSpecId(null)}
                            className="btn-secondary"
                            style={{ padding: "0.45rem 1rem", fontSize: "0.8rem" }}
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add Form */}
          <div className="card" style={{ padding: "1.5rem" }}>
            <h3 style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: "1.12rem", marginBottom: "1rem", display: "flex", alignItems: "center", gap: 6, color: "var(--color-ink)" }}>
              <Plus size={18} color="var(--color-amber)" /> Nueva Especialidad
            </h3>

            <div style={{ display: "grid", gap: "1rem" }}>
              <div>
                <label htmlFor="spec-nombre" style={{ display: "block", fontSize: "0.78rem", fontWeight: 600, marginBottom: "0.25rem" }}>Nombre del plato</label>
                <input
                  id="spec-nombre"
                  type="text"
                  value={newSpecName}
                  onChange={(e) => setNewSpecName(e.target.value)}
                  placeholder="Ej: Trucha al Ajo del Chef"
                  className="input-editorial"
                  style={{ padding: "0.5rem 0.7rem", fontSize: "0.84rem" }}
                />
              </div>

              <div>
                <label htmlFor="spec-precio" style={{ display: "block", fontSize: "0.78rem", fontWeight: 600, marginBottom: "0.25rem" }}>Precio (Bs)</label>
                <input
                  id="spec-precio"
                  type="number"
                  min={0}
                  value={newSpecPrecio}
                  onChange={(e) => setNewSpecPrecio(e.target.value)}
                  placeholder="Ej: 35"
                  className="input-editorial"
                  style={{ padding: "0.5rem 0.7rem", fontSize: "0.84rem" }}
                />
              </div>

              <ImageUpload label="Imagen" currentUrl={newSpecImagen} onUrlChange={setNewSpecImagen} compact />

              <button
                onClick={handleAddSpecialty}
                disabled={!newSpecName || !newSpecPrecio || specSaving}
                className="btn-primary"
                style={{ width: "100%", justifyContent: "center", padding: "0.6rem 1rem", fontSize: "0.84rem", marginTop: 4 }}
              >
                {specSaving ? "Guardando..." : "Agregar Especialidad"}
              </button>
            </div>
          </div>

        </div>
      )}
    </div>
  );
}
