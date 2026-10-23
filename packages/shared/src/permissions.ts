/** BR-RBAC: every action is protected by a permission, never by a role name. Roles are data. */
export const PERMISSIONS = {
  BID_PLACE: 'bid.place',
  WALLET_VIEW: 'wallet.view',
  WALLET_DEPOSIT: 'wallet.deposit',
  BIDS_VIEW_OWN: 'bids.view_own',
  LOT_CREATE: 'lot.create',
  LOT_CANCEL: 'lot.cancel',
  LOT_VIEW_OWN: 'lot.view_own',
  CATALOG_SEARCH: 'catalog.search',
} as const;
export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/**
 * Initial roles (seeded on boot). Visitor = no session, no private permissions.
 * BR-USER-01: two distinct roles, the auctioneer sells and the bidder buys. BR-RBAC-02: a role is a set of permissions
 * (Visitor, Bidder, Auctioneer). BR-RBAC-05: the split between selling and buying comes only from these permission sets.
 */
export const DEFAULT_ROLES: { name: string; publicSignup: boolean; permissions: PermissionKey[] }[] = [
  {
    name: 'bidder',
    publicSignup: true,
    permissions: [PERMISSIONS.BID_PLACE, PERMISSIONS.WALLET_VIEW, PERMISSIONS.WALLET_DEPOSIT, PERMISSIONS.BIDS_VIEW_OWN],
  },
  {
    name: 'auctioneer',
    publicSignup: true,
    permissions: [PERMISSIONS.LOT_CREATE, PERMISSIONS.LOT_CANCEL, PERMISSIONS.LOT_VIEW_OWN, PERMISSIONS.CATALOG_SEARCH],
  },
];
