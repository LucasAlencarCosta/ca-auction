import { Body, Controller, HttpException, HttpStatus, Post } from '@nestjs/common';
import { z } from 'zod';
import { cfg } from '../../../config';
import { ZodPipe } from '../../../shared/zod.pipe';
import { CatalogService } from '../application/catalog.service';
import { CATALOG_MODES } from '../domain/catalog.types';

const modeBody = z.object({ mode: z.enum(CATALOG_MODES), missingIds: z.array(z.string()).optional() });
const parseBody = new ZodPipe(modeBody);

/** BR-QA-07: switches the behavior of the external API. Only exists with TEST_MODE=1 (404 otherwise). */
@Controller('test/catalog')
export class CatalogTestController {
  constructor(private catalog: CatalogService) {}

  @Post()
  setMode(@Body() raw: unknown) {
    if (!cfg().testMode) throw new HttpException({ code: 'NOT_FOUND', message: 'Not found.' }, HttpStatus.NOT_FOUND);
    const body = parseBody.transform(raw);
    this.catalog.setMode(body.mode, body.missingIds ?? []);
    return { mode: body.mode, missingIds: body.missingIds ?? [] };
  }
}
