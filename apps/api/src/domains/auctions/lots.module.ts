import { Module } from '@nestjs/common';
import { LotsReadModule } from './lots-read.module';
import { AuditModule } from '../audit/audit.module';
import { CatalogModule } from '../catalog/catalog.module';
import { LotsService } from './application/lots/lots.service';
import { SellerPanelService } from './application/lots/seller-panel.service';
import { ShowcaseService } from './application/lots/showcase.service';
import { LotsController } from './presentation/lots/lots.controller';

/** Auctions feature module: lots (create/cancel), showcase and seller panel. PrismaService/ClockService come from the global kernel, RealtimeService from the global realtime module. */
@Module({
  imports: [LotsReadModule, CatalogModule, AuditModule],
  controllers: [LotsController],
  providers: [LotsService, ShowcaseService, SellerPanelService],
  exports: [LotsService, ShowcaseService, SellerPanelService],
})
export class LotsModule {}
