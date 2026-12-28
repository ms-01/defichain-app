export type IcxTabType = 'orders' | 'htlcs';

export type IcxStatusSource = 'governance' | 'unavailable';

export type IcxOrderDirection = 'INTERNAL' | 'EXTERNAL';

export interface IcxOrderItem {
  txId: string;
  status: string;
  type: string;
  tokenSymbol: string;
  pairKey: string;
  pairLabel: string;
  ownerAddress: string;
  amountFrom: string;
  amountToFill: string;
  orderPrice: string;
  amountToFillInToAsset: string;
  height: number;
  expireHeight: number;
  expired: boolean;
}

export interface IcxHtlcItem {
  txId: string;
  type: string;
  status: string;
  offerTx: string;
  amount: string;
  counterAmount: string;
  hash: string;
  timeout: number;
  height: number;
  refundHeight: number;
}

export interface IcxPairSummary {
  pairKey: string;
  tokenSymbol: string;
  openCount: number;
  bestAsk: string | null;
  bestBid: string | null;
  lastFilledPrice: string | null;
}

export interface SpvStatusSummary {
  available: boolean;
  connected: boolean;
  currentHeight: number;
  estimatedHeight: number;
  balance: number;
  error: string;
}

export interface CreateIcxOrderPayload {
  direction: IcxOrderDirection;
  tokenSymbol: string;
  ownerAddress: string;
  receivePubkey?: string;
  amountFrom: string;
  orderPrice: string;
  expiry?: number;
}

export interface MakeIcxOfferPayload {
  orderTx: string;
  amount: string;
  ownerAddress: string;
  receivePubkey?: string;
}

export interface IcxBootstrapData {
  icxEnabled: boolean;
  statusSource: IcxStatusSource;
  statusError: string;
  orders: IcxOrderItem[];
  htlcs: IcxHtlcItem[];
  ordersError: string;
  htlcsError: string;
  currentBlockHeight: number;
  availableTokens: string[];
  spv: SpvStatusSummary;
}
