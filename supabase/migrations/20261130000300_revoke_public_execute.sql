-- No function in public is executable by PUBLIC (house-manager's
-- revoke_public_execute). is_class_teacher is security definer and is called
-- by RLS policies as the querying role; import_week is the app's one RPC.
revoke execute on function
  public.is_class_teacher(uuid),
  public.import_week(uuid, date, date, text[], jsonb, jsonb)
  from public, anon;
grant execute on function
  public.is_class_teacher(uuid),
  public.import_week(uuid, date, date, text[], jsonb, jsonb)
  to authenticated, service_role;

-- Without "in schema": a per-schema default cannot take away the built-in
-- PUBLIC grant.
alter default privileges for role postgres revoke execute on functions from public;
