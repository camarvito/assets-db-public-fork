import { z } from 'zod';
import { AtivoBaseInputSchema } from './ativo.js';
import {
  AtivoRendaFixaInputSchema,
  applyRendaFixaCrossValidation,
} from './ativo-renda-fixa.js';

// =====================================================
// Campos extras específicos de Debênture
// Tipo simples: além de base + RF, só `emissor` (a empresa
// emissora — debênture é dívida corporativa). Sem
// quantidade/valor nominal (diferente de CRI/CRA).
// =====================================================

export const DebExtrasInputSchema = z.object({
  emissor: z.string().max(200, 'Máximo 200 caracteres').nullable().optional(),
});

// =====================================================
// Input (POST/PUT body)
// =====================================================

const debInputBase = AtivoBaseInputSchema
  .merge(AtivoRendaFixaInputSchema)
  .merge(DebExtrasInputSchema);

export const DebInputSchema = applyRendaFixaCrossValidation(debInputBase);
export type DebInput = z.infer<typeof DebInputSchema>;

// =====================================================
// Response (GET / POST 201 / PUT 200)
// =====================================================

export const DebResponseSchema = debInputBase.extend({
  id: z.string(),
  tipo: z.literal('DEB'),
  criadoEm: z.string(),
  atualizadoEm: z.string(),
});

export type DebResponse = z.infer<typeof DebResponseSchema>;
