import { Controller, Get, Param, Query } from '@nestjs/common';
import { MyBidItem, PERMISSIONS, Page, ReceiptView } from '@leiloes/shared';
import { z } from 'zod';
import { AuthUser, CurrentUser, RequirePermission } from '../../../../shared/auth.decorators';
import { ZodPipe } from '../../../../shared/zod.pipe';
import { MyBidsService } from '../../application/settlement/my-bids.service';
import { ReceiptsService } from '../../application/settlement/receipts.service';

const myBidsQuery = z.object({
  tab: z.enum(['participating', 'history']).default('participating'),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});

/** Public receipt (BR-SETTLE-06): no permission needed, anyone with the link can open it. */
@Controller('receipts')
export class ReceiptsController {
  constructor(private receipts: ReceiptsService) {}

  @Get(':code')
  get(@Param('code') code: string): Promise<ReceiptView> {
    return this.receipts.get(code);
  }
}

/** My bids (F09). */
@Controller('me')
export class MyBidsController {
  constructor(private myBids: MyBidsService) {}

  @Get('bids')
  @RequirePermission(PERMISSIONS.BIDS_VIEW_OWN)
  list(@CurrentUser() user: AuthUser, @Query(new ZodPipe(myBidsQuery)) q: z.infer<typeof myBidsQuery>): Promise<Page<MyBidItem>> {
    return this.myBids.list(user.id, q.tab, q.page);
  }
}
