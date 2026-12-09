-- Agent-run accounting fields are owned by the server credit lifecycle.
-- Keep regular run reads and non-accounting writes on their current policies.
CREATE OR REPLACE FUNCTION public.bw_protect_agent_run_credit_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.credits_reserved IS DISTINCT FROM 0
        OR NEW.credits_state IS DISTINCT FROM 'none' THEN
        RAISE EXCEPTION 'Agent-run credit fields are managed by the server'
          USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.credits_reserved IS DISTINCT FROM OLD.credits_reserved
      OR NEW.credits_state IS DISTINCT FROM OLD.credits_state THEN
      RAISE EXCEPTION 'Agent-run credit fields are managed by the server'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.bw_protect_agent_run_credit_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS bw_protect_agent_run_credit_fields ON public.agent_runs;
CREATE TRIGGER bw_protect_agent_run_credit_fields
BEFORE INSERT OR UPDATE OF credits_reserved, credits_state ON public.agent_runs
FOR EACH ROW EXECUTE FUNCTION public.bw_protect_agent_run_credit_fields();
