import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { BidInput, PlaceBidResult, bidSchema } from '@leiloes/shared';
import { z } from 'zod';
import { AuthUser, CurrentUser, RequireLogin } from '../../../../shared/auth.decorators';
import { ZodPipe } from '../../../../shared/zod.pipe';
import { BiddingService } from '../../application/bidding/bidding.service';

/**
 * Same contract as `bidSchema`, but the amount is only required to be a number here: a fractional, zero or negative
 * amount is refused by the engine with BID_INVALID_AMOUNT (the code the web translates), not with VALIDATION_FAILED.
 */
const bidBodySchema = bidSchema.extend({ amountCents: z.number() });

@Controller('lots')
export class BiddingController {
  constructor(private bidding: BiddingService) {}

  /** The route only requires a session (visitor -> AUTH_REQUIRED); the service checks `bid.place` to tell auctioneers apart. */
  @Post(':id/bids') @HttpCode(201) @RequireLogin()
  place(@CurrentUser() user: AuthUser, @Param('id') lotId: string, @Body(new ZodPipe(bidBodySchema)) body: BidInput): Promise<PlaceBidResult> {
    return this.bidding.placeBid(user.id, lotId, body.amountCents, body.idempotencyKey);
  }
}
