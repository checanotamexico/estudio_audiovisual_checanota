-- Enable Supabase Realtime (postgres_changes) for all 12 Studio operational tables
DO $$
DECLARE
  tbl text;
  studio_tables text[] := ARRAY[
    'episodes',
    'news_items',
    'episode_scripts',
    'script_segments',
    'render_jobs',
    'qa_results',
    'media_assets',
    'publication_signatures',
    'episode_approvals',
    'distribution_jobs',
    'cost_ledger',
    'characters'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY studio_tables LOOP
      IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END $$;
