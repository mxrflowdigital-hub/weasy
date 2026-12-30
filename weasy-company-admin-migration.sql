-- WEASY: e-mail e gerenciamento de usuários vinculados à empresa
ALTER TABLE public.company_members
ADD COLUMN IF NOT EXISTS email text;

ALTER TABLE public.company_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Company owners can read their members" ON public.company_members;
CREATE POLICY "Company owners can read their members"
ON public.company_members
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = company_members.company_id
      AND c.owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Company owners can update their members" ON public.company_members;
CREATE POLICY "Company owners can update their members"
ON public.company_members
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = company_members.company_id
      AND c.owner_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = company_members.company_id
      AND c.owner_id = auth.uid()
  )
);
