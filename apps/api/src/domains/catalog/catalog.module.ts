import { Module } from '@nestjs/common';
import { CatalogService } from './application/catalog.service';
import { ScryfallClient } from './infrastructure/scryfall.client';
import { CatalogController } from './presentation/catalog.controller';
import { CatalogTestController } from './presentation/catalog-test.controller';

/** F03 (back): normalized Scryfall search, cache of viewed items and test-mode simulation. Public surface: CatalogService. */
@Module({
  controllers: [CatalogController, CatalogTestController],
  providers: [CatalogService, ScryfallClient],
  exports: [CatalogService],
})
export class CatalogModule {}
