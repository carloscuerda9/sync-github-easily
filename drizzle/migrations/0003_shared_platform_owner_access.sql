CREATE TABLE public.platform_owners (user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE);
GRANT SELECT ON public.platform_owners TO authenticated;
GRANT ALL ON public.platform_owners TO service_role;
ALTER TABLE public.platform_owners ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own owner membership" ON public.platform_owners FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
INSERT INTO public.platform_owners(user_id) VALUES ('db033ca5-8c30-45d1-b022-5c41f1bab199'),('abcc21ce-3ac6-41dc-9315-b66c28618ad9');
CREATE OR REPLACE FUNCTION public.is_owner(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT _user_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.platform_owners o WHERE o.user_id = _user_id); $$;
REVOKE EXECUTE ON FUNCTION public.is_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_owner(uuid) TO authenticated, service_role;