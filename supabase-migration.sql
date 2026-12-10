-- GastroCocha — Migración incremental para bases existentes
BEGIN;

-- 1. Enlace exacto de Google Maps en locales y solicitudes
ALTER TABLE public.lugares ADD COLUMN IF NOT EXISTS google_maps_url TEXT;
ALTER TABLE public.solicitudes ADD COLUMN IF NOT EXISTS google_maps_url TEXT;

-- 2. Tabla de métricas reales de visitas y clics en mapa para En Tendencia
CREATE TABLE IF NOT EXISTS public.metricas_interaccion (
  id BIGSERIAL PRIMARY KEY,
  tipo VARCHAR(30) NOT NULL CHECK (tipo IN ('view', 'map_click')),
  entidad_tipo VARCHAR(20) NOT NULL CHECK (entidad_tipo IN ('plato', 'lugar', 'especialidad')),
  plato_id BIGINT REFERENCES public.platos(id) ON DELETE CASCADE,
  lugar_id BIGINT REFERENCES public.lugares(id) ON DELETE CASCADE,
  especialidad_nombre VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_metricas_created ON public.metricas_interaccion(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_metricas_plato ON public.metricas_interaccion(plato_id);
CREATE INDEX IF NOT EXISTS idx_metricas_lugar ON public.metricas_interaccion(lugar_id);

ALTER TABLE public.metricas_interaccion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.metricas_interaccion FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.metricas_interaccion_id_seq FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.metricas_interaccion TO service_role;
GRANT USAGE ON SEQUENCE public.metricas_interaccion_id_seq TO service_role;

-- Cambios de catálogo realizados como una sola transacción.
CREATE OR REPLACE FUNCTION public.replace_lugar_platos(target_lugar BIGINT, target_platos BIGINT[])
RETURNS VOID
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  PERFORM 1 FROM public.lugares WHERE id = target_lugar FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Local no encontrado';
  END IF;

  INSERT INTO public.plato_lugar (lugar_id, plato_id, precio_aproximado, especialidad)
  SELECT target_lugar, requested.id, p.precio_referencial, FALSE
  FROM unnest(target_platos) AS requested(id)
  LEFT JOIN public.platos p ON p.id = requested.id
  ON CONFLICT (plato_id, lugar_id) DO NOTHING;

  DELETE FROM public.plato_lugar
  WHERE lugar_id = target_lugar AND NOT (plato_id = ANY(target_platos));
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_lugar_solicitud(target_solicitud BIGINT, new_lugar JSONB, target_platos BIGINT[])
RETURNS BOOLEAN
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  request_status TEXT;
  lugar_id BIGINT;
BEGIN
  SELECT status INTO request_status FROM public.solicitudes WHERE id = target_solicitud FOR UPDATE;
  IF NOT FOUND OR request_status IS DISTINCT FROM 'pendiente' THEN
    RETURN COALESCE(request_status = 'aprobado', FALSE);
  END IF;

  INSERT INTO public.lugares (
    provincia_id, nombre, slug, direccion, telefono, lat, lng, google_maps_url,
    activo, aprobado, contacto_propietario, nombre_propietario, email_propietario, especialidades
  )
  SELECT
    x.provincia_id, x.nombre, x.slug, x.direccion, x.telefono, x.lat, x.lng, x.google_maps_url,
    TRUE, TRUE, x.contacto_propietario, x.nombre_propietario, x.email_propietario, x.especialidades
  FROM jsonb_populate_record(NULL::public.lugares, new_lugar) x
  RETURNING id INTO lugar_id;

  PERFORM public.replace_lugar_platos(lugar_id, target_platos);
  UPDATE public.solicitudes SET status = 'aprobado' WHERE id = target_solicitud;
  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_lugar_specialty(
  target_lugar BIGINT, target_specialty BIGINT, new_name TEXT, new_price NUMERIC,
  new_image TEXT, replace_image BOOLEAN
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  items JSONB;
  previous_name TEXT;
BEGIN
  SELECT especialidades INTO items FROM public.lugares WHERE id = target_lugar FOR UPDATE;
  SELECT item->>'nombre' INTO previous_name
  FROM jsonb_array_elements(items) AS item WHERE item->>'id' = target_specialty::TEXT;

  IF previous_name IS NULL THEN
    RETURN FALSE;
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(items) AS item
    WHERE item->>'id' <> target_specialty::TEXT AND lower(btrim(item->>'nombre')) = lower(btrim(new_name))
  ) THEN
    RAISE EXCEPTION 'Ya existe una especialidad con ese nombre';
  END IF;

  UPDATE public.lugares
  SET especialidades = (
    SELECT jsonb_agg(
      CASE WHEN item->>'id' = target_specialty::TEXT
        THEN item || jsonb_build_object('nombre', new_name, 'precio', new_price)
          || CASE WHEN replace_image THEN jsonb_build_object('imagen_url', new_image) ELSE '{}'::JSONB END
        ELSE item
      END ORDER BY position
    )
    FROM jsonb_array_elements(items) WITH ORDINALITY AS entry(item, position)
  )
  WHERE id = target_lugar;

  IF previous_name IS DISTINCT FROM new_name THEN
    UPDATE public.resenas SET especialidad_nombre = new_name
    WHERE lugar_id = target_lugar AND lower(btrim(especialidad_nombre)) = lower(btrim(previous_name));
    UPDATE public.metricas_interaccion SET especialidad_nombre = new_name
    WHERE lugar_id = target_lugar AND entidad_tipo = 'especialidad'
      AND lower(btrim(especialidad_nombre)) = lower(btrim(previous_name));
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_lugar_platos(BIGINT, BIGINT[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.approve_lugar_solicitud(BIGINT, JSONB, BIGINT[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_lugar_specialty(BIGINT, BIGINT, TEXT, NUMERIC, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_lugar_platos(BIGINT, BIGINT[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.approve_lugar_solicitud(BIGINT, JSONB, BIGINT[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.update_lugar_specialty(BIGINT, BIGINT, TEXT, NUMERIC, TEXT, BOOLEAN) TO service_role;

COMMIT;
