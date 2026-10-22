import { createHmac } from 'crypto';
import { cfg } from '../config';

/** RN-PRI-02: estável dentro de um lote, diferente entre lotes, sem expor dados pessoais. */
export const pseudonymFor = (lotId: string, userId: string): string =>
  'Licitante ' + createHmac('sha256', cfg().pseudonymSecret).update(`${lotId}:${userId}`).digest('hex').slice(0, 4).toUpperCase();
