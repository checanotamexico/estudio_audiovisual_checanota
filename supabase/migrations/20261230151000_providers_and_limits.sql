-- ============================================================================
-- Proveedores y Límites Operativos (Presupuesto, Reintentos y Configuración)
-- Tablas persistentes, triggers de validación/auditoría/notificación,
-- aislamiento de credenciales cifradas y políticas RLS estrictas.
-- ============================================================================

-- 1. Tabla de Límites de Presupuesto y Reintentos (singleton 'default')
CREATE TABLE IF NOT EXISTS public.operational_limits (
  id text PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  limite_diario_episodio_usd numeric(10, 4) NOT NULL DEFAULT 15.0000,
  umbral_alerta_sobrecosto_pct integer NOT NULL DEFAULT 85,
  maximo_reintentos_capsula integer NOT NULL DEFAULT 3,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.operational_limits IS
  'Límites globales de presupuesto diario por episodio (USD), umbral de alerta de sobrecosto (%) y máximo de reintentos por cápsula.';

INSERT INTO public.operational_limits (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- 2. Tabla de Configuración Operativa de Proveedores (sin secretos en texto plano)
CREATE TABLE IF NOT EXISTS public.provider_configs (
  provider_key text PRIMARY KEY CHECK (
    provider_key IN (
      'supabase',
      'cloudflare_r2',
      'google_gemini',
      'elevenlabs',
      'resend',
      'youtube_data_api'
    )
  ),
  display_name text NOT NULL,
  category text NOT NULL,
  status text NOT NULL DEFAULT 'habilitado' CHECK (
    status IN ('habilitado', 'pausado', 'mantenimiento')
  ),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  credential_masked text,
  has_custom_credential boolean NOT NULL DEFAULT false,
  credential_updated_at timestamptz,
  last_connection_status text NOT NULL DEFAULT 'untested' CHECK (
    last_connection_status IN ('ok', 'error', 'untested')
  ),
  last_connection_checked_at timestamptz,
  last_connection_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.provider_configs IS
  'Estado operativo y parámetros no sensibles de cada proveedor externo. Nunca almacena credenciales en texto plano.';

INSERT INTO public.provider_configs (provider_key, display_name, category, status, config)
VALUES
  (
    'supabase',
    'Supabase',
    'Base de datos, Auth y Realtime',
    'habilitado',
    '{"schema": "public", "realtime_enabled": true}'::jsonb
  ),
  (
    'cloudflare_r2',
    'Cloudflare R2',
    'Almacenamiento de video y maestros',
    'habilitado',
    '{"bucket_name": "", "default_prefix": "finales/"}'::jsonb
  ),
  (
    'google_gemini',
    'Google Gemini',
    'Investigación y generación de guiones',
    'habilitado',
    '{"model": "gemini-3.5-flash-lite", "temperature": 0.3}'::jsonb
  ),
  (
    'elevenlabs',
    'ElevenLabs',
    'Síntesis de voz TTS del elenco',
    'habilitado',
    '{"model_id": "eleven_multilingual_v2", "default_voice_id": ""}'::jsonb
  ),
  (
    'resend',
    'Resend',
    'Notificaciones y alertas por correo',
    'habilitado',
    '{"from_email": "reportes@michinoticiero.local", "test_recipient": ""}'::jsonb
  ),
  (
    'youtube_data_api',
    'YouTube Data API',
    'Distribución automática de video',
    'habilitado',
    '{"default_privacy": "unlisted", "default_category_id": "25"}'::jsonb
  )
ON CONFLICT (provider_key) DO NOTHING;

-- 3. Tabla aislada de Credenciales Cifradas (exclusiva para service_role)
CREATE TABLE IF NOT EXISTS public.provider_credentials (
  provider_key text PRIMARY KEY REFERENCES public.provider_configs(provider_key) ON DELETE CASCADE,
  encrypted_secret text NOT NULL,
  key_version text NOT NULL DEFAULT 'v1',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.provider_credentials IS
  'Almacén cifrado (AES-256-GCM) de credenciales rotadas desde Configuración. Acceso bloqueado para anon y authenticated.';

-- ============================================================================
-- 4. Triggers de Validación, Auditoría y Notificación Dinámica
-- ============================================================================
CREATE OR REPLACE FUNCTION public.validate_operational_limits()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.limite_diario_episodio_usd IS NULL OR NEW.limite_diario_episodio_usd <= 0 THEN
    RAISE EXCEPTION
      'Valor inválido en Límites: el límite diario por episodio (USD) debe ser mayor a 0 (recibido: %).',
      NEW.limite_diario_episodio_usd
      USING ERRCODE = '22023';
  END IF;

  IF NEW.umbral_alerta_sobrecosto_pct IS NULL
     OR NEW.umbral_alerta_sobrecosto_pct < 1
     OR NEW.umbral_alerta_sobrecosto_pct > 100 THEN
    RAISE EXCEPTION
      'Valor inválido en Límites: el umbral de alerta de sobrecosto (%%) debe estar entre 1 y 100 (recibido: %).',
      NEW.umbral_alerta_sobrecosto_pct
      USING ERRCODE = '22023';
  END IF;

  IF NEW.maximo_reintentos_capsula IS NULL
     OR NEW.maximo_reintentos_capsula < 0
     OR NEW.maximo_reintentos_capsula > 10 THEN
    RAISE EXCEPTION
      'Valor inválido en Límites: el máximo de reintentos por cápsula debe estar entre 0 y 10 (recibido: %).',
      NEW.maximo_reintentos_capsula
      USING ERRCODE = '22023';
  END IF;

  NEW.updated_at := now();
  IF NEW.updated_by IS NULL THEN
    NEW.updated_by := auth.uid();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_operational_limits ON public.operational_limits;
CREATE TRIGGER trg_validate_operational_limits
  BEFORE INSERT OR UPDATE ON public.operational_limits
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_operational_limits();

CREATE OR REPLACE FUNCTION public.audit_operational_limits_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  payload jsonb;
BEGIN
  payload := jsonb_build_object(
    'limite_diario_episodio_usd', NEW.limite_diario_episodio_usd,
    'umbral_alerta_sobrecosto_pct', NEW.umbral_alerta_sobrecosto_pct,
    'maximo_reintentos_capsula', NEW.maximo_reintentos_capsula,
    'updated_at', NEW.updated_at,
    'updated_by', NEW.updated_by
  );

  INSERT INTO public.audit_logs (
    request_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) VALUES (
    gen_random_uuid()::text,
    COALESCE(NEW.updated_by, auth.uid()),
    'update_operational_limits',
    'operational_limits',
    NEW.id,
    payload
  );

  PERFORM pg_notify('operational_limits_changed', payload::text);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_operational_limits ON public.operational_limits;
CREATE TRIGGER trg_audit_operational_limits
  AFTER UPDATE ON public.operational_limits
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_operational_limits_change();

CREATE OR REPLACE FUNCTION public.validate_provider_configs()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status NOT IN ('habilitado', 'pausado', 'mantenimiento') THEN
    RAISE EXCEPTION
      'Estado de proveedor inválido: "%" (valores permitidos: habilitado, pausado, mantenimiento).',
      NEW.status
      USING ERRCODE = '22023';
  END IF;

  IF NEW.config IS NULL OR jsonb_typeof(NEW.config) <> 'object' THEN
    RAISE EXCEPTION
      'Parámetros de proveedor inválidos para %: config debe ser un objeto JSON.',
      NEW.provider_key
      USING ERRCODE = '22023';
  END IF;

  NEW.updated_at := now();
  IF NEW.updated_by IS NULL THEN
    NEW.updated_by := auth.uid();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_provider_configs ON public.provider_configs;
CREATE TRIGGER trg_validate_provider_configs
  BEFORE INSERT OR UPDATE ON public.provider_configs
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_provider_configs();

CREATE OR REPLACE FUNCTION public.audit_provider_configs_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  payload jsonb;
BEGIN
  payload := jsonb_build_object(
    'provider_key', NEW.provider_key,
    'status', NEW.status,
    'config', NEW.config,
    'has_custom_credential', NEW.has_custom_credential,
    'last_connection_status', NEW.last_connection_status,
    'updated_at', NEW.updated_at,
    'updated_by', NEW.updated_by
  );

  INSERT INTO public.audit_logs (
    request_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) VALUES (
    gen_random_uuid()::text,
    COALESCE(NEW.updated_by, auth.uid()),
    'update_provider_config',
    'provider_config',
    NEW.provider_key,
    payload
  );

  PERFORM pg_notify('provider_config_changed', payload::text);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_provider_configs ON public.provider_configs;
CREATE TRIGGER trg_audit_provider_configs
  AFTER UPDATE ON public.provider_configs
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_provider_configs_change();

-- Revocar ejecución pública directa de funciones trigger SECURITY DEFINER
REVOKE ALL ON FUNCTION public.audit_operational_limits_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.audit_provider_configs_change() FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 5. Permisos de API y Políticas RLS
-- ============================================================================
ALTER TABLE public.operational_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_credentials ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.operational_limits TO authenticated;
GRANT ALL ON public.operational_limits TO service_role;

GRANT SELECT, INSERT, UPDATE ON public.provider_configs TO authenticated;
GRANT ALL ON public.provider_configs TO service_role;

-- Aislamiento total de credenciales cifradas: solo service_role
REVOKE ALL ON public.provider_credentials FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.provider_credentials TO service_role;

DO $$
BEGIN
  -- operational_limits policies
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'operational_limits'
      AND policyname = 'authenticated read operational_limits'
  ) THEN
    CREATE POLICY "authenticated read operational_limits"
      ON public.operational_limits FOR SELECT TO authenticated USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'operational_limits'
      AND policyname = 'admins insert operational_limits'
  ) THEN
    CREATE POLICY "admins insert operational_limits"
      ON public.operational_limits FOR INSERT TO authenticated
      WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'operational_limits'
      AND policyname = 'admins update operational_limits'
  ) THEN
    CREATE POLICY "admins update operational_limits"
      ON public.operational_limits FOR UPDATE TO authenticated
      USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  -- provider_configs policies
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'provider_configs'
      AND policyname = 'authenticated read provider_configs'
  ) THEN
    CREATE POLICY "authenticated read provider_configs"
      ON public.provider_configs FOR SELECT TO authenticated USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'provider_configs'
      AND policyname = 'admins insert provider_configs'
  ) THEN
    CREATE POLICY "admins insert provider_configs"
      ON public.provider_configs FOR INSERT TO authenticated
      WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'provider_configs'
      AND policyname = 'admins update provider_configs'
  ) THEN
    CREATE POLICY "admins update provider_configs"
      ON public.provider_configs FOR UPDATE TO authenticated
      USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ============================================================================
-- 6. Supabase Realtime para sincronización en vivo
-- ============================================================================
DO $$
DECLARE
  tbl text;
  target_tables text[] := ARRAY['operational_limits', 'provider_configs'];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY target_tables LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END $$;
