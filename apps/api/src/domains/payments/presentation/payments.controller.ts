import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { DepositInput, PERMISSIONS, Page, Wallet, WalletEntryView, depositSchema } from '@leiloes/shared';
import { AuthUser, CurrentUser, RequirePermission } from '../../../shared/auth.decorators';
import { ZodPipe } from '../../../shared/zod.pipe';
import { PaymentsService } from '../application/payments.service';

@Controller('wallet')
export class PaymentsController {
  constructor(private payments: PaymentsService) {}

  @Get() @RequirePermission(PERMISSIONS.WALLET_VIEW)
  get(@CurrentUser() user: AuthUser): Promise<Wallet> { return this.payments.getWallet(user.id); }

  @Post('deposit') @HttpCode(200) @RequirePermission(PERMISSIONS.WALLET_DEPOSIT)
  deposit(@CurrentUser() user: AuthUser, @Body(new ZodPipe(depositSchema)) body: DepositInput): Promise<Wallet> {
    return this.payments.deposit(user.id, body.amountCents, body.idempotencyKey);
  }

  @Get('entries') @RequirePermission(PERMISSIONS.WALLET_VIEW)
  entries(@CurrentUser() user: AuthUser, @Query('page') page?: string): Promise<Page<WalletEntryView>> {
    return this.payments.entries(user.id, Number.parseInt(page ?? '1', 10));
  }
}
