-- WEASY — PERMISSÕES DO PAINEL EMPRESARIAL
-- Permite ao responsável da empresa congelar/reativar suas vagas
-- e atualizar etapas das candidaturas vinculadas às próprias vagas.

GRANT UPDATE ON TABLE public.jobs TO authenticated;
DROP POLICY IF EXISTS "Company owners can manage own jobs" ON public.jobs;
CREATE POLICY "Company owners can manage own jobs"
ON public.jobs
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.companies c
    WHERE c.id = jobs.company_id
      AND c.owner_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.companies c
    WHERE c.id = jobs.company_id
      AND c.owner_id = auth.uid()
  )
);

GRANT UPDATE ON TABLE public.applications TO authenticated;
DROP POLICY IF EXISTS "Company owners can update own applications" ON public.applications;
CREATE POLICY "Company owners can update own applications"
ON public.applications
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.jobs j
    JOIN public.companies c ON c.id = j.company_id
    WHERE j.id = applications.job_id
      AND c.owner_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.jobs j
    JOIN public.companies c ON c.id = j.company_id
    WHERE j.id = applications.job_id
      AND c.owner_id = auth.uid()
  )
);
