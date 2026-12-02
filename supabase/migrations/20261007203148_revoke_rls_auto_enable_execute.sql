-- The Supabase-owned event trigger remains registered, but its function must not be callable over PostgREST.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;
