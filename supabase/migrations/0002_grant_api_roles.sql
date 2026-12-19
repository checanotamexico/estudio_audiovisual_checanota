-- Permisos mínimos para los procesos internos del servidor.
-- RLS permanece habilitado para las tablas.

grant usage on schema public to service_role;

grant select, insert, update, delete
on table
  public.episodes,
  public.episode_approvals,
  public.publication_signatures,
  public.distribution_jobs
to service_role;

grant usage, select
on all sequences in schema public
to service_role;

grant execute
on function public.prevent_unsigned_publication()
to service_role;
