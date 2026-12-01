-- claim_my_passes() must only hand a guest pass to an account whose email
-- is CONFIRMED. Without this, anyone could sign up with someone else's
-- address (unconfirmed) and claim a pass bought with it.
--
-- ADDITIVE: replaces one function body, touches no data. Not applied by
-- the code change that added it; run it yourself in the SQL Editor.
create or replace function public.claim_my_passes()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.passes p
     set user_id = auth.uid()
    from auth.users u
   where u.id = auth.uid()
     and p.user_id is null
     and u.email is not null
     and u.email_confirmed_at is not null
     and lower(p.email) = lower(u.email);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.claim_my_passes() from public, anon;
grant execute on function public.claim_my_passes() to authenticated;
