import { API, type DepositInput, type Page, type Wallet, type WalletEntryView } from '@leiloes/shared';
import { http } from '@/shared/lib/api';

export const paymentsEndpoints = {
  wallet: () => http.get<Wallet>(API.wallet),
  deposit: (input: DepositInput) => http.post<Wallet>(API.walletDeposit, input),
  entries: (page = 1) => http.get<Page<WalletEntryView>>(API.walletEntries, { query: { page } }),
};
