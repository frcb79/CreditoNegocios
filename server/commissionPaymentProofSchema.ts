export const COMMISSION_PROOF_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS public.commission_payment_proofs (
 commission_id varchar PRIMARY KEY REFERENCES public.commissions(id) ON DELETE RESTRICT,
 file_name varchar(180) NOT NULL,
 mime_type varchar NOT NULL CHECK(mime_type IN ('application/pdf','image/png','image/jpeg')),
 file_bytes bytea NOT NULL CHECK(octet_length(file_bytes) BETWEEN 1 AND 10485760),
 sha256 char(64) NOT NULL,
 effective_date date NOT NULL,
 uploaded_by varchar NOT NULL,
 created_at timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')
);
ALTER TABLE public.commission_payment_proofs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.commission_payment_proofs FROM PUBLIC;
DO $proof_roles$ DECLARE api_role text; BEGIN
 FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
  EXECUTE format('REVOKE ALL ON public.commission_payment_proofs FROM %I',api_role);
 END LOOP;
END $proof_roles$;
`;
