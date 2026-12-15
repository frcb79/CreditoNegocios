export const CLIENT_PROFILE_CHANGE_SCHEMA_SQL=`
CREATE TABLE IF NOT EXISTS public.client_profile_changes (
 id varchar PRIMARY KEY DEFAULT gen_random_uuid()::text,
 client_id varchar NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
 previous_type varchar NOT NULL,
 new_type varchar NOT NULL,
 reason varchar(500) NOT NULL,
 changed_by varchar NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 previous_profile jsonb NOT NULL,
 created_at timestamp NOT NULL DEFAULT now()
);
ALTER TABLE public.client_profile_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.client_profile_changes FROM PUBLIC;
DO $profile_roles$ DECLARE api_role text; BEGIN
 FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
  EXECUTE format('REVOKE ALL ON public.client_profile_changes FROM %I',api_role);
 END LOOP;
END $profile_roles$;
`;
