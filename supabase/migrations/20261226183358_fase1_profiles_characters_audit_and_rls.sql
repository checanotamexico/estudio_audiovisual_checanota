-- 1. Profiles (usuarios autorizados)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'editor', 'viewer')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 2. Characters (personajes de El Michinoticiero)
CREATE TABLE IF NOT EXISTS public.characters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  role text NOT NULL,
  voice_model text NOT NULL,
  rig_asset_key text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.characters ENABLE ROW LEVEL SECURITY;

INSERT INTO public.characters (slug, name, role, voice_model, rig_asset_key)
VALUES
  ('michi-conductora', 'Michi Conductora', 'Titular de estudio · Apertura y cierre', 'ElevenLabs · es-MX-conductora-v3', 'maestros/rigs/michi_conductora_studio_v5.glb'),
  ('michi-reportero', 'Michi Reportero', 'Enlace en calle y política', 'ElevenLabs · es-MX-reportero-v2', 'maestros/rigs/michi_reportero_rig_v4.glb'),
  ('michi-analista', 'Michi Analista', 'Contexto económico y datos', 'ElevenLabs · es-MX-analista-v2', 'maestros/rigs/michi_analista_desk_v3.glb'),
  ('michi-clima', 'Michi Clima', 'Movilidad, clima y avisos locales', 'ElevenLabs · es-MX-clima-v1', 'maestros/rigs/michi_clima_chroma_v2.glb')
ON CONFLICT (slug) DO NOTHING;

-- 3. Audit Logs (auditoría con request_id)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);

-- 4. Helper function for admin RLS checks
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'admin'
      AND is_active = true
  );
$$;

-- 5. RLS Policies for new & previously uncovered tables
DO $$
DECLARE
  tbl text;
  read_tables text[] := ARRAY[
    'publication_signatures',
    'job_runs',
    'cost_ledger',
    'news_items',
    'episode_scripts',
    'media_assets',
    'render_jobs',
    'qa_results',
    'voice_catalog',
    'characters',
    'audit_logs'
  ];
BEGIN
  FOREACH tbl IN ARRAY read_tables LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'authenticated read ' || tbl
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true)',
        'authenticated read ' || tbl,
        tbl
      );
    END IF;
  END LOOP;
END $$;

-- Profiles: users read own profile, admins read/manage all
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'users read own profile'
  ) THEN
    CREATE POLICY "users read own profile" ON public.profiles
      FOR SELECT TO authenticated
      USING ((SELECT auth.uid()) = id OR public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'audit_logs' AND policyname = 'authenticated insert audit_logs'
  ) THEN
    CREATE POLICY "authenticated insert audit_logs" ON public.audit_logs
      FOR INSERT TO authenticated
      WITH CHECK ((SELECT auth.uid()) = actor_id OR actor_id IS NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'episode_approvals' AND policyname = 'admins insert approvals'
  ) THEN
    CREATE POLICY "admins insert approvals" ON public.episode_approvals
      FOR INSERT TO authenticated
      WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'publication_signatures' AND policyname = 'admins insert signatures'
  ) THEN
    CREATE POLICY "admins insert signatures" ON public.publication_signatures
      FOR INSERT TO authenticated
      WITH CHECK (public.is_admin());
  END IF;
END $$;
