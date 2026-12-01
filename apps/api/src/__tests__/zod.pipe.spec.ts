import { z } from 'zod';
import { ZodPipe } from '../shared/zod.pipe';
import { AppError } from '../shared/app-error';

const schema = z.object({ email: z.string().email(), nested: z.object({ qty: z.number().int().positive() }) });

describe('ZodPipe', () => {
  const pipe = new ZodPipe(schema);

  it('returns the parsed value when valid', () => {
    expect(pipe.transform({ email: 'a@b.co', nested: { qty: 2 } })).toEqual({ email: 'a@b.co', nested: { qty: 2 } });
  });

  it('throws VALIDATION_FAILED with data.fields listing every invalid field by dotted path', () => {
    try {
      pipe.transform({ email: 'nope', nested: { qty: 0 } });
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      const err = e as AppError;
      expect(err.code).toBe('VALIDATION_FAILED');
      expect(err.getStatus()).toBe(400);
      const { data } = err.getResponse() as { data: { fields: { field: string; message: string }[] } };
      expect(data.fields.map((f) => f.field).sort()).toEqual(['email', 'nested.qty']);
    }
  });

  it('rejects non-object input', () => {
    expect(() => pipe.transform(null)).toThrow(AppError);
  });
});
