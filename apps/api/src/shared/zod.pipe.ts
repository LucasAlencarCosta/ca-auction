import { PipeTransform } from '@nestjs/common';
import { ZodSchema } from 'zod';
import { AppError } from './app-error';

/** Usage: @Body(new ZodPipe(schema)). Failure becomes VALIDATION_FAILED with data.fields = [{ field, message }]. */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private schema: ZodSchema<T>) {}
  transform(value: unknown): T {
    const r = this.schema.safeParse(value);
    if (r.success) return r.data;
    throw new AppError('VALIDATION_FAILED', { fields: r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) });
  }
}
