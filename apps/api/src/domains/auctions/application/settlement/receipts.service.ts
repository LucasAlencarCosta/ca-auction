import { Injectable } from '@nestjs/common';
import { ReceiptView } from '@leiloes/shared';
import { AppError } from '../../../../shared/app-error';
import { PrismaService } from '../../../../shared/prisma.service';
import { pseudonymFor } from '../../../../shared/pseudonym';

/** Public receipt (BR-SETTLE-06). Never exposes names, e-mails or ids of the bidder (BR-PRIV-01). */
@Injectable()
export class ReceiptsService {
  constructor(private prisma: PrismaService) {}

  async get(code: string): Promise<ReceiptView> {
    const r = await this.prisma.receipt.findUnique({ where: { code }, include: { lot: { include: { seller: { select: { displayName: true } } } } } });
    if (!r) throw new AppError('RECEIPT_NOT_FOUND');
    return {
      code: r.code,
      lotId: r.lotId,
      title: r.lot.title,
      subtitle: r.lot.subtitle,
      imageUrl: r.lot.imageUrl,
      finalCents: r.amountCents,
      issuedAt: r.issuedAt.toISOString(),
      sellerName: r.lot.seller.displayName, // BR-PRIV-04: the auctioneer is shown by display name
      winnerPseudonym: pseudonymFor(r.lotId, r.winnerId),
      bidCount: r.bidCount,
      source: r.lot.source,
      chainHead: r.chainHead,
    };
  }
}
