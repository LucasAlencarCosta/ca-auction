import { PipeTransform } from '@nestjs/common';
import { ZodSchema } from 'zod';
import { AppError } from './app-error';

/** Uso: @Body(new ZodPipe(schema)). Erro vira DADOS_INVALIDOS com data.fields = [{ field, message }]. */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private schema: ZodSchema<T>) {}
  transform(value: unknown): T {
    const r = this.schema.safeParse(value);
    if (r.success) return r.data;
    throw new AppError('DADOS_INVALIDOS', { fields: r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) });
  }
}
