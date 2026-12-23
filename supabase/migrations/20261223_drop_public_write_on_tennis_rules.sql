-- "WITH CHECK (true)" without a role let anyone holding the public anon key write rules.
-- The service role bypasses RLS, so the ETL scripts need no write policy at all.
DROP POLICY IF EXISTS "Service role write access" ON public.tennis_rules;
DROP POLICY IF EXISTS "Service role can insert tennis rules" ON public.tennis_rules;
DROP POLICY IF EXISTS "Service role can update tennis rules" ON public.tennis_rules;
DROP POLICY IF EXISTS "Service role can delete tennis rules" ON public.tennis_rules;
