import { z } from 'zod';

/** Body of POST /api/test/clock. `reset` runs first, then `now`, then `advanceMs`. */
export const clockInputSchema = z
  .object({
    now: z.string().datetime().optional(),
    advanceMs: z.number().int().optional(),
    reset: z.boolean().optional(),
  })
  .strict();
export type ClockInput = z.infer<typeof clockInputSchema>;
