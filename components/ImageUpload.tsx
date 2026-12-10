"use client";
import { useState, useRef } from "react";
import { UploadCloud, ImagePlus, Link2, Trash2, Loader2, CheckCircle2 } from "lucide-react";

interface Props {
  currentUrl: string;
  onUrlChange: (url: string) => void;
  label?: string;
  placeholder?: string;
  compact?: boolean;
}

export function ImageUpload({
  currentUrl,
  onUrlChange,
  label,
  placeholder = "https://ejemplo.com/imagen.jpg",
  compact = false,
}: Props) {
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [showUrlInput, setShowUrlInput] = useState(Boolean(currentUrl));
  const [previewBroken, setPreviewBroken] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const uploadFile = async (file: File) => {
    setUploadError("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (res.ok && data.url) {
        setPreviewBroken(false);
        onUrlChange(data.url);
      } else {
        setUploadError(data.error || "No se pudo subir la imagen.");
      }
    } catch {
      setUploadError("Error de conexión al subir la imagen.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      uploadFile(file);
    } else if (file) {
      setUploadError("Solo se permiten archivos de imagen (JPG, PNG, WEBP o GIF).");
    }
  };

  const handleClear = () => {
    setUploadError("");
    setPreviewBroken(false);
    onUrlChange("");
  };

  const thumbSize = compact ? 64 : 84;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
      {label && (
        <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--color-text-muted)" }}>
          {label}
        </span>
      )}

      {/* Visual dropzone + preview */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.9rem",
          padding: compact ? "0.65rem 0.75rem" : "0.85rem 1rem",
          borderRadius: "var(--radius-md)",
          border: dragOver
            ? "2px dashed var(--color-amber)"
            : "1.5px dashed rgba(200, 112, 42, 0.4)",
          background: dragOver
            ? "rgba(200, 112, 42, 0.08)"
            : "var(--color-cream)",
          transition: "border-color 0.15s, background 0.15s",
          flexWrap: "wrap",
        }}
      >
        {/* Preview box / Upload Logo */}
        <div
          style={{
            width: thumbSize,
            height: thumbSize,
            borderRadius: "var(--radius-md)",
            overflow: "hidden",
            background: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          {currentUrl && !previewBroken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentUrl}
              alt="Vista previa"
              onError={() => setPreviewBroken(true)}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
                color: "var(--color-amber)",
              }}
            >
              <ImagePlus size={compact ? 22 : 28} strokeWidth={1.75} />
            </div>
          )}
        </div>

        {/* Upload action & metadata */}
        <div style={{ flex: 1, minWidth: 180, display: "flex", flexDirection: "column", gap: "0.4rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "0.45rem 0.85rem",
                borderRadius: "var(--radius-pill)",
                background: "var(--color-ink)",
                color: "var(--color-cream)",
                fontSize: "0.78rem",
                fontWeight: 600,
                cursor: uploading ? "wait" : "pointer",
                opacity: uploading ? 0.7 : 1,
              }}
            >
              {uploading ? (
                <>
                  <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />
                  Subiendo...
                </>
              ) : (
                <>
                  <UploadCloud size={15} />
                  {currentUrl ? "Cambiar imagen" : "Subir imagen"}
                </>
              )}
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleFileChange}
                disabled={uploading}
                style={{ display: "none" }}
              />
            </label>

            {currentUrl && (
              <button
                type="button"
                onClick={handleClear}
                disabled={uploading}
                title="Quitar imagen"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "0.42rem 0.7rem",
                  borderRadius: "var(--radius-pill)",
                  border: "1px solid rgba(220, 38, 38, 0.28)",
                  background: "var(--color-danger-bg)",
                  color: "var(--color-danger)",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <Trash2 size={13} /> Quitar
              </button>
            )}
          </div>

          <p style={{ fontSize: "0.73rem", color: "var(--color-muted)", lineHeight: 1.4, margin: 0 }}>
            {currentUrl && !previewBroken ? (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "var(--color-forest)", fontWeight: 600 }}>
                <CheckCircle2 size={12} /> Imagen lista · Arrastra otra para reemplazar
              </span>
            ) : (
              "Arrastra una foto aquí o pulsa Subir imagen (JPG, PNG, WEBP, GIF · máx. 5 MB)"
            )}
          </p>

          <button
            type="button"
            onClick={() => setShowUrlInput((prev) => !prev)}
            style={{
              alignSelf: "flex-start",
              background: "none",
              border: "none",
              padding: 0,
              fontSize: "0.72rem",
              color: "var(--color-primary-dark)",
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              textDecoration: "underline",
              textUnderlineOffset: "2px",
            }}
          >
            <Link2 size={12} />
            {showUrlInput ? "Ocultar enlace externo" : "O pegar URL externa"}
          </button>
        </div>
      </div>

      {showUrlInput && (
        <input
          type="text"
          value={currentUrl}
          onChange={(e) => {
            setPreviewBroken(false);
            onUrlChange(e.target.value);
          }}
          placeholder={placeholder}
          aria-label="URL externa de imagen"
          className="input-editorial"
          style={{ padding: "0.45rem 0.7rem", fontSize: "0.8rem" }}
        />
      )}

      {uploadError && (
        <p role="alert" style={{ fontSize: "0.76rem", color: "var(--color-danger)", fontWeight: 500, margin: 0 }}>
          {uploadError}
        </p>
      )}
    </div>
  );
}
