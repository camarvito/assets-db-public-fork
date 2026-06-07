-- Migration: adiciona o tipo de ativo Debênture (DEB).
-- Debênture é um título de renda fixa simples: reaproveita ativos_renda_fixa
-- e tem uma única tabela folha `debs` com o campo extra `emissor`.

-- =====================================================
-- 1. Estende enum TipoAtivo com o novo tipo DEB.
-- =====================================================
ALTER TYPE "TipoAtivo" ADD VALUE IF NOT EXISTS 'DEB';

-- =====================================================
-- 2. Cria a tabela folha debs (só ativo_id + emissor),
--    com FK para ativos_renda_fixa (mesmo padrão das
--    demais folhas de renda fixa).
-- =====================================================
CREATE TABLE "debs" (
    "ativo_id" TEXT NOT NULL,
    "emissor"  TEXT,

    CONSTRAINT "debs_pkey" PRIMARY KEY ("ativo_id")
);

ALTER TABLE "debs"
    ADD CONSTRAINT "debs_ativo_id_fkey"
        FOREIGN KEY ("ativo_id")
        REFERENCES "ativos_renda_fixa"("ativo_id")
        ON DELETE CASCADE
        ON UPDATE CASCADE;
