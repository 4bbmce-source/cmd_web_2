-- Habilitar extensão UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Criar tabela de relatórios
CREATE TABLE relatorio_operacional_daily_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  organization_name TEXT NOT NULL,
  reference_date TEXT NOT NULL,
  status TEXT NOT NULL,
  fiscal_name TEXT,
  personnel JSONB NOT NULL DEFAULT '[]'::jsonb,
  vehicles JSONB NOT NULL DEFAULT '[]'::jsonb,
  equipment JSONB NOT NULL DEFAULT '[]'::jsonb,
  occurrences JSONB NOT NULL DEFAULT '{}'::jsonb,
  general_observations TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Criar tabela de registro de plantão
CREATE TABLE comandoweb_on_duty_registry (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "userName" TEXT NOT NULL,
  role TEXT NOT NULL,
  date TEXT NOT NULL,
  "orgId" TEXT,
  "updatedAt" BIGINT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ativar RLS
ALTER TABLE relatorio_operacional_daily_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE comandoweb_on_duty_registry ENABLE ROW LEVEL SECURITY;

-- Políticas de Acesso Livre (replicação do Firestore rules)
CREATE POLICY "Allow public read daily_reports" ON relatorio_operacional_daily_reports FOR SELECT TO anon USING (true);
CREATE POLICY "Allow public insert daily_reports" ON relatorio_operacional_daily_reports FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Allow public update daily_reports" ON relatorio_operacional_daily_reports FOR UPDATE TO anon USING (true);

CREATE POLICY "Allow public read on_duty" ON comandoweb_on_duty_registry FOR SELECT TO anon USING (true);
CREATE POLICY "Allow public insert on_duty" ON comandoweb_on_duty_registry FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Allow public update on_duty" ON comandoweb_on_duty_registry FOR UPDATE TO anon USING (true);
CREATE POLICY "Allow public delete on_duty" ON comandoweb_on_duty_registry FOR DELETE TO anon USING (true);

-- Permissões de acesso aos papéis
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON relatorio_operacional_daily_reports TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON comandoweb_on_duty_registry TO anon, authenticated;
