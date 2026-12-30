-- ============================================================================
-- Calendario Operativo Diario Dinámico (America/Mexico_City · CST)
-- Tabla persistente, validación cronológica por trigger, auditoría,
-- notificación pg_notify para recarga dinámica, Realtime y políticas RLS.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.operational_schedule (
  id text PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  timezone text NOT NULL DEFAULT 'America/Mexico_City' CHECK (timezone = 'America/Mexico_City'),
  investigacion_automatica time without time zone NOT NULL DEFAULT '03:00:00',
  corte_editorial time without time zone NOT NULL DEFAULT '04:30:00',
  inicio_renderizado time without time zone NOT NULL DEFAULT '05:00:00',
  limite_maestro_revision time without time zone NOT NULL DEFAULT '06:30:00',
  alerta_critica_retraso time without time zone NOT NULL DEFAULT '06:45:00',
  publicacion_programada time without time zone NOT NULL DEFAULT '08:00:00',
  resumen_diario_operativo time without time zone NOT NULL DEFAULT '20:00:00',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.operational_schedule IS
  'Calendario operativo diario vigente del estudio en zona horaria America/Mexico_City (CST).';

-- Seed inicial idempotente con horarios base (03:00 a 20:00 CST)
INSERT INTO public.operational_schedule (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 1. Función y Trigger BEFORE INSERT OR UPDATE:
--    Validación cronológica estricta + auditoría automática (updated_at/by)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.validate_operational_schedule_cst()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.investigacion_automatica >= NEW.corte_editorial THEN
    RAISE EXCEPTION
      'Secuencia inválida en Calendario CST: Investigación automática (%) debe ser estrictamente anterior a Corte editorial (%).',
      to_char(NEW.investigacion_automatica, 'HH24:MI'),
      to_char(NEW.corte_editorial, 'HH24:MI')
      USING ERRCODE = '22023';
  END IF;

  IF NEW.corte_editorial > NEW.inicio_renderizado THEN
    RAISE EXCEPTION
      'Secuencia inválida en Calendario CST: Corte editorial (%) debe ser anterior o igual a Inicio de renderizado (%).',
      to_char(NEW.corte_editorial, 'HH24:MI'),
      to_char(NEW.inicio_renderizado, 'HH24:MI')
      USING ERRCODE = '22023';
  END IF;

  IF NEW.inicio_renderizado >= NEW.limite_maestro_revision THEN
    RAISE EXCEPTION
      'Secuencia inválida en Calendario CST: Inicio de renderizado (%) debe ser estrictamente anterior a Límite maestro listo para revisión (%).',
      to_char(NEW.inicio_renderizado, 'HH24:MI'),
      to_char(NEW.limite_maestro_revision, 'HH24:MI')
      USING ERRCODE = '22023';
  END IF;

  IF NEW.limite_maestro_revision >= NEW.alerta_critica_retraso THEN
    RAISE EXCEPTION
      'Secuencia inválida en Calendario CST: Límite maestro listo para revisión (%) debe ser estrictamente anterior a Alerta crítica de retraso (%).',
      to_char(NEW.limite_maestro_revision, 'HH24:MI'),
      to_char(NEW.alerta_critica_retraso, 'HH24:MI')
      USING ERRCODE = '22023';
  END IF;

  IF NEW.alerta_critica_retraso >= NEW.publicacion_programada THEN
    RAISE EXCEPTION
      'Secuencia inválida en Calendario CST: Alerta crítica de retraso (%) debe ser estrictamente anterior a Publicación programada (%).',
      to_char(NEW.alerta_critica_retraso, 'HH24:MI'),
      to_char(NEW.publicacion_programada, 'HH24:MI')
      USING ERRCODE = '22023';
  END IF;

  IF NEW.publicacion_programada >= NEW.resumen_diario_operativo THEN
    RAISE EXCEPTION
      'Secuencia inválida en Calendario CST: Publicación programada (%) debe ser estrictamente anterior a Resumen diario operativo (%).',
      to_char(NEW.publicacion_programada, 'HH24:MI'),
      to_char(NEW.resumen_diario_operativo, 'HH24:MI')
      USING ERRCODE = '22023';
  END IF;

  NEW.updated_at := now();
  IF NEW.updated_by IS NULL THEN
    NEW.updated_by := auth.uid();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_operational_schedule_cst ON public.operational_schedule;
CREATE TRIGGER trg_validate_operational_schedule_cst
  BEFORE INSERT OR UPDATE ON public.operational_schedule
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_operational_schedule_cst();

-- ============================================================================
-- 2. Función y Trigger AFTER INSERT OR UPDATE:
--    Emisión de evento pg_notify para recarga dinámica del worker
-- ============================================================================
CREATE OR REPLACE FUNCTION public.notify_operational_schedule_changed()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  payload jsonb;
BEGIN
  payload := jsonb_build_object(
    'event', 'operational_schedule_updated',
    'timezone', NEW.timezone,
    'investigacion_automatica', to_char(NEW.investigacion_automatica, 'HH24:MI'),
    'corte_editorial', to_char(NEW.corte_editorial, 'HH24:MI'),
    'inicio_renderizado', to_char(NEW.inicio_renderizado, 'HH24:MI'),
    'limite_maestro_revision', to_char(NEW.limite_maestro_revision, 'HH24:MI'),
    'alerta_critica_retraso', to_char(NEW.alerta_critica_retraso, 'HH24:MI'),
    'publicacion_programada', to_char(NEW.publicacion_programada, 'HH24:MI'),
    'resumen_diario_operativo', to_char(NEW.resumen_diario_operativo, 'HH24:MI'),
    'updated_at', NEW.updated_at,
    'updated_by', NEW.updated_by
  );

  PERFORM pg_notify('operational_schedule_changed', payload::text);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_operational_schedule_changed ON public.operational_schedule;
CREATE TRIGGER trg_notify_operational_schedule_changed
  AFTER INSERT OR UPDATE ON public.operational_schedule
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_operational_schedule_changed();

-- ============================================================================
-- 3. Permisos de API (Data API) y Políticas RLS
--    - SELECT: authenticated y service_role
--    - INSERT / UPDATE: exclusivamente administradores activos (public.is_admin())
-- ============================================================================
ALTER TABLE public.operational_schedule ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.operational_schedule TO authenticated;
GRANT ALL ON public.operational_schedule TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'operational_schedule'
      AND policyname = 'authenticated read operational_schedule'
  ) THEN
    CREATE POLICY "authenticated read operational_schedule"
      ON public.operational_schedule
      FOR SELECT
      TO authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'operational_schedule'
      AND policyname = 'admins insert operational_schedule'
  ) THEN
    CREATE POLICY "admins insert operational_schedule"
      ON public.operational_schedule
      FOR INSERT
      TO authenticated
      WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'operational_schedule'
      AND policyname = 'admins update operational_schedule'
  ) THEN
    CREATE POLICY "admins update operational_schedule"
      ON public.operational_schedule
      FOR UPDATE
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ============================================================================
-- 4. Habilitar Supabase Realtime para sincronización en vivo con StudioShell/Panel
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'operational_schedule'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.operational_schedule;
    END IF;
  END IF;
END $$;
