-- Permisos de lectura para revisores autenticados.
-- RLS permanece habilitado y las políticas siguen aplicándose.

grant usage on schema public to authenticated;

grant select
on table
  public.episodes,
  public.episode_approvals,
  public.publication_signatures,
  public.distribution_jobs
to authenticated;
