import { Controller, Get, Param, Query } from '@nestjs/common';
import { PERMISSIONS } from '@leiloes/shared';
import { z } from 'zod';
import { RequirePermission } from '../../../shared/auth.decorators';
import { ZodPipe } from '../../../shared/zod.pipe';
import { CatalogService } from '../application/catalog.service';

const searchQuery = z.object({
  q: z.string().trim().min(1, 'Enter what you want to search for.').max(200),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

/** F03: item search for auctioneers creating a lot (UC06). Shapes in docs/engineering/api-contract.md. */
@Controller('catalog')
export class CatalogController {
  constructor(private catalog: CatalogService) {}

  @Get('search')
  @RequirePermission(PERMISSIONS.CATALOG_SEARCH)
  search(@Query(new ZodPipe(searchQuery)) query: z.infer<typeof searchQuery>) {
    return this.catalog.search(query.q, query.page);
  }

  @Get('recent')
  @RequirePermission(PERMISSIONS.CATALOG_SEARCH)
  async recent() {
    return { items: await this.catalog.recent() };
  }

  @Get('items/:source/:id')
  @RequirePermission(PERMISSIONS.CATALOG_SEARCH)
  item(@Param('source') source: string, @Param('id') id: string) {
    return this.catalog.getItem(source, id);
  }
}
