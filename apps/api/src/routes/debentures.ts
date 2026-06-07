import { DebInputSchema } from '@assets-db/shared';
import { makeAtivoTypeRoutes } from './_ativo-routes.js';

export const debentureRoutes = makeAtivoTypeRoutes({
  tipo: 'DEB',
  leafRelation: 'deb',
  inputSchema: DebInputSchema,
});
