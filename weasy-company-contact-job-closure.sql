-- Weasy: contato da empresa e observação de encerramento de vagas
-- Execute no Supabase > SQL Editor antes de publicar a nova versão.
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS contact_email text;

ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS closure_note text;

-- Os status finished e cancelled são usados para distinguir vagas encerradas
-- de vagas canceladas. As políticas RLS existentes não são modificadas.
