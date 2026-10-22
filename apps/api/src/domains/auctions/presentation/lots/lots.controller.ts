import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CreateLotInput, LotRoom, PERMISSIONS, SellerPanel, ShowcasePage, createLotSchema } from '@leiloes/shared';
import { z } from 'zod';
import { AuthUser, CurrentUser, RequirePermission } from '../../../../shared/auth.decorators';
import { ZodPipe } from '../../../../shared/zod.pipe';
import { LotsReadService } from '../../application/lots-read.service';
import { LotsService } from '../../application/lots/lots.service';
import { SellerPanelService } from '../../application/lots/seller-panel.service';
import { ShowcaseService } from '../../application/lots/showcase.service';

const page = z.coerce.number().int().min(1).max(100_000).default(1);
const showcaseQuery = z.object({
  area: z.enum(['live', 'scheduled', 'ended']).default('live'),
  page,
  q: z.string().trim().max(100).optional(),
  minCents: z.coerce.number().int().min(0).optional(),
  maxCents: z.coerce.number().int().min(0).optional(),
  endsWithinMin: z.coerce.number().int().min(1).max(525_600).optional(),
});
const mineQuery = z.object({ state: z.enum(['live', 'scheduled', 'ended', 'cancelled']).optional(), page });

/** Lots: creation, cancellation, showcase, seller panel and the room (HTTP). Bids/audit routes live in other features. */
@Controller('lots')
export class LotsController {
  constructor(
    private lots: LotsService,
    private showcase: ShowcaseService,
    private panel: SellerPanelService,
    private read: LotsReadService,
  ) {}

  @Get()
  list(@Query(new ZodPipe(showcaseQuery)) q: z.infer<typeof showcaseQuery>): Promise<ShowcasePage> {
    return this.showcase.list(q.area, q.page, { q: q.q, minCents: q.minCents, maxCents: q.maxCents, endsWithinMin: q.endsWithinMin });
  }

  @Post()
  @HttpCode(201)
  @RequirePermission(PERMISSIONS.LOT_CREATE)
  create(@CurrentUser() user: AuthUser, @Body(new ZodPipe(createLotSchema)) body: CreateLotInput): Promise<LotRoom> {
    return this.lots.create(user.id, body);
  }

  // Declared BEFORE ':id' so "mine" is not read as a lot id.
  @Get('mine')
  @RequirePermission(PERMISSIONS.LOT_VIEW_OWN)
  mine(@CurrentUser() user: AuthUser, @Query(new ZodPipe(mineQuery)) q: z.infer<typeof mineQuery>): Promise<SellerPanel> {
    return this.panel.mine(user.id, q.state, q.page);
  }

  @Get(':id')
  room(@Param('id') id: string, @CurrentUser() user: AuthUser | null): Promise<LotRoom> {
    return this.read.getRoom(id, user?.id ?? null);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermission(PERMISSIONS.LOT_CANCEL)
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<LotRoom> {
    return this.lots.cancel(user.id, id);
  }
}
