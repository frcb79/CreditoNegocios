export const DAILY_CREDIT_REPORT_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS public.daily_credit_report_events (
  report_date date PRIMARY KEY,
  recipient_email varchar NOT NULL,
  status varchar NOT NULL CHECK(status IN ('claimed','sent','uncertain')),
  request_count integer NOT NULL CHECK(request_count>=0),
  provider_message_id varchar,
  created_at timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  sent_at timestamp
);
ALTER TABLE public.daily_credit_report_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.daily_credit_report_events FROM PUBLIC;
DO $daily_report$ DECLARE api_role text; BEGIN
  FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
    EXECUTE format('REVOKE ALL ON public.daily_credit_report_events FROM %I',api_role);
  END LOOP;
END $daily_report$;
`;
