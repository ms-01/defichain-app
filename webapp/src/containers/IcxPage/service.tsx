import RpcClient from '../../utils/rpc-client';
import { getErrorMessage } from '../../utils/utility';
import {
  CreateIcxOrderPayload,
  IcxBootstrapData,
  IcxHtlcItem,
  IcxOrderItem,
  IcxPairSummary,
  MakeIcxOfferPayload,
  SpvStatusSummary,
} from './interfaces';

export const ICX_GOV_ATTRIBUTE_KEY = 'v0/params/feature/icx';

export const DEFAULT_ICX_TOKENS = ['DFI', 'DUSD'];

export const parseIcxEnabledFromAttributes = (
  govResult: Record<string, any> | null | undefined
): boolean => {
  if (!govResult || typeof govResult !== 'object') {
    return false;
  }
  const attributes =
    govResult.ATTRIBUTES && typeof govResult.ATTRIBUTES === 'object'
      ? govResult.ATTRIBUTES
      : govResult;
  const raw = attributes[ICX_GOV_ATTRIBUTE_KEY];
  if (typeof raw === 'boolean') {
    return raw;
  }
  if (typeof raw === 'string') {
    return raw.trim().toLowerCase() === 'true';
  }
  return false;
};

const toDecimalString = (val: any): string => {
  if (val === undefined || val === null || val === '') {
    return '0';
  }
  return String(val);
};

export const buildPairKey = (tokenSymbol: string): string => {
  const clean = (tokenSymbol || 'DFC').trim().toUpperCase();
  return `${clean}/BTC`;
};

export const normalizeIcxOrders = (
  raw: Record<string, any> | null | undefined
): IcxOrderItem[] => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return [];
  }
  return Object.entries(raw)
    .filter(
      ([key, value]) =>
        key !== 'WARNING' && value && typeof value === 'object'
    )
    .map(([txId, entry]: [string, any]) => {
      const type = String(entry.type || 'UNKNOWN').toUpperCase();
      const tokenSymbol =
        type === 'INTERNAL'
          ? String(entry.tokenFrom || 'DFC')
          : String(entry.tokenTo || 'DFC');
      const fromLabel =
        type === 'INTERNAL'
          ? tokenSymbol
          : String(entry.chainFrom || 'BTC');
      const toLabel =
        type === 'INTERNAL'
          ? String(entry.chainTo || 'BTC')
          : tokenSymbol;
      return {
        txId,
        status: String(entry.status || 'UNKNOWN').toUpperCase(),
        type,
        tokenSymbol,
        pairKey: buildPairKey(tokenSymbol),
        pairLabel: `${fromLabel} -> ${toLabel}`,
        ownerAddress: String(entry.ownerAddress || ''),
        amountFrom: toDecimalString(entry.amountFrom),
        amountToFill: toDecimalString(entry.amountToFill),
        orderPrice: toDecimalString(entry.orderPrice),
        amountToFillInToAsset: toDecimalString(entry.amountToFillInToAsset),
        height: Number(entry.height || 0),
        expireHeight: Number(entry.expireHeight || 0),
        expired: Boolean(entry.expired),
      };
    })
    .sort((a, b) => b.height - a.height);
};

export const normalizeIcxHtlcs = (
  raw: Record<string, any> | null | undefined
): IcxHtlcItem[] => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return [];
  }
  return Object.entries(raw)
    .filter(
      ([key, value]) =>
        key !== 'WARNING' && value && typeof value === 'object'
    )
    .map(([txId, entry]: [string, any]) => {
      const type = String(entry.type || 'UNKNOWN').toUpperCase();
      const counterAmount =
        entry.amountInEXTAsset !== undefined
          ? toDecimalString(entry.amountInEXTAsset)
          : toDecimalString(entry.amountInDFCAsset);
      return {
        txId,
        type,
        status: String(entry.status || 'UNKNOWN').toUpperCase(),
        offerTx: String(entry.offerTx || ''),
        amount: toDecimalString(entry.amount),
        counterAmount,
        hash: String(entry.hash || ''),
        timeout: Number(entry.timeout || 0),
        height: Number(entry.height || 0),
        refundHeight: Number(entry.refundHeight || 0),
      };
    })
    .sort((a, b) => b.height - a.height);
};

export const computePairSummaries = (
  orders: IcxOrderItem[]
): IcxPairSummary[] => {
  const byPair = new Map<string, IcxOrderItem[]>();
  for (const order of orders) {
    const existing = byPair.get(order.pairKey) ?? [];
    existing.push(order);
    byPair.set(order.pairKey, existing);
  }

  const summaries: IcxPairSummary[] = [];
  for (const [pairKey, pairOrders] of byPair.entries()) {
    const openOrders = pairOrders.filter(
      (o) => o.status === 'OPEN' && !o.expired && Number(o.orderPrice) > 0
    );
    const internalPrices = openOrders
      .filter((o) => o.type === 'INTERNAL')
      .map((o) => Number(o.orderPrice));
    const externalPrices = openOrders
      .filter((o) => o.type === 'EXTERNAL')
      .map((o) => Number(o.orderPrice));
    const filledOrder = pairOrders.find(
      (o) => o.status === 'FILLED' && Number(o.orderPrice) > 0
    );

    summaries.push({
      pairKey,
      tokenSymbol: pairOrders[0]?.tokenSymbol || 'DFC',
      openCount: openOrders.length,
      bestAsk:
        internalPrices.length > 0
          ? String(Math.min(...internalPrices))
          : null,
      bestBid:
        externalPrices.length > 0
          ? String(Math.max(...externalPrices))
          : null,
      lastFilledPrice: filledOrder ? filledOrder.orderPrice : null,
    });
  }

  return summaries.sort((a, b) => {
    if (a.pairKey === 'DFI/BTC') return -1;
    if (b.pairKey === 'DFI/BTC') return 1;
    return b.openCount - a.openCount || a.pairKey.localeCompare(b.pairKey);
  });
};

export const computeEstimatedCounterAmount = (
  amountFrom: string,
  orderPrice: string
): string | null => {
  const amount = Number(amountFrom);
  const price = Number(orderPrice);
  if (!Number.isFinite(amount) || !Number.isFinite(price) || amount <= 0 || price <= 0) {
    return null;
  }
  return (amount * price).toFixed(8).replace(/\.?0+$/, '');
};

export const buildEmptySpvStatus = (error = ''): SpvStatusSummary => ({
  available: false,
  connected: false,
  currentHeight: 0,
  estimatedHeight: 0,
  balance: 0,
  error,
});

export type IcxReadRpcClient = Pick<
  RpcClient,
  'getGovAttribute' | 'icxListOrders' | 'icxListHtlcs'
> &
  Partial<
    Pick<
      RpcClient,
      | 'getLatestSyncedBlock'
      | 'getTokenBalancesBySymbol'
      | 'spvSyncStatus'
      | 'spvGetBalance'
    >
  >;

export const handleFetchIcxData = async (
  rpcClient: IcxReadRpcClient = new RpcClient()
): Promise<IcxBootstrapData> => {
  let icxEnabled = false;
  let statusSource: IcxBootstrapData['statusSource'] = 'unavailable';
  let statusError = '';

  try {
    const attributes = await rpcClient.getGovAttribute('ATTRIBUTES');
    icxEnabled = parseIcxEnabledFromAttributes(attributes);
    statusSource = 'governance';
  } catch (e) {
    icxEnabled = false;
    statusSource = 'unavailable';
    statusError = getErrorMessage(e);
  }

  let orders: IcxOrderItem[] = [];
  let ordersError = '';
  try {
    const rawOrders = await rpcClient.icxListOrders({ limit: 50 });
    orders = normalizeIcxOrders(rawOrders);
  } catch (e) {
    ordersError = getErrorMessage(e);
  }

  const htlcs: IcxHtlcItem[] = [];
  const htlcsError = '';

  let currentBlockHeight = 0;
  if (typeof rpcClient.getLatestSyncedBlock === 'function') {
    try {
      currentBlockHeight = Number(await rpcClient.getLatestSyncedBlock()) || 0;
    } catch {
      currentBlockHeight = 0;
    }
  }

  const tokenSet = new Set<string>(DEFAULT_ICX_TOKENS);

  let spv = buildEmptySpvStatus();
  if (typeof rpcClient.spvSyncStatus === 'function') {
    try {
      const syncStatus = await rpcClient.spvSyncStatus();
      const balance =
        typeof rpcClient.spvGetBalance === 'function'
          ? await rpcClient.spvGetBalance().catch(() => 0)
          : 0;
      spv = {
        available: Boolean(syncStatus),
        connected: Boolean(syncStatus?.connected),
        currentHeight: Number(syncStatus?.current || 0),
        estimatedHeight: Number(syncStatus?.estimated || 0),
        balance: Number(balance || 0),
        error: '',
      };
    } catch (e) {
      spv = buildEmptySpvStatus(getErrorMessage(e));
    }
  }

  return {
    icxEnabled,
    statusSource,
    statusError,
    orders,
    htlcs,
    ordersError,
    htlcsError,
    currentBlockHeight,
    availableTokens: Array.from(tokenSet),
    spv,
  };
};

export const handleCreateIcxOrder = async (
  payload: CreateIcxOrderPayload,
  rpcClient: Pick<RpcClient, 'icxCreateOrder'> = new RpcClient()
): Promise<string> => {
  const amountFrom = Number(payload.amountFrom);
  const orderPrice = Number(payload.orderPrice);
  if (!Number.isFinite(amountFrom) || amountFrom <= 0) {
    throw new Error('Amount must be greater than 0');
  }
  if (!Number.isFinite(orderPrice) || orderPrice <= 0) {
    throw new Error('Order price must be greater than 0');
  }
  if (!payload.ownerAddress.trim()) {
    throw new Error('Owner address is required');
  }

  const request: Parameters<RpcClient['icxCreateOrder']>[0] =
    payload.direction === 'INTERNAL'
      ? {
          tokenFrom: payload.tokenSymbol.trim(),
          chainTo: 'BTC',
          ownerAddress: payload.ownerAddress.trim(),
          receivePubkey: payload.receivePubkey?.trim(),
          amountFrom,
          orderPrice,
          ...(payload.expiry ? { expiry: payload.expiry } : {}),
        }
      : {
          chainFrom: 'BTC',
          tokenTo: payload.tokenSymbol.trim(),
          ownerAddress: payload.ownerAddress.trim(),
          amountFrom,
          orderPrice,
          ...(payload.expiry ? { expiry: payload.expiry } : {}),
        };

  return rpcClient.icxCreateOrder(request);
};

export const handleMakeIcxOffer = async (
  payload: MakeIcxOfferPayload,
  rpcClient: Pick<RpcClient, 'icxMakeOffer'> = new RpcClient()
): Promise<string> => {
  const amount = Number(payload.amount);
  if (!payload.orderTx.trim()) {
    throw new Error('Order TX is required');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Offer amount must be greater than 0');
  }
  if (!payload.ownerAddress.trim()) {
    throw new Error('Owner address is required');
  }

  return rpcClient.icxMakeOffer({
    orderTx: payload.orderTx.trim(),
    amount,
    ownerAddress: payload.ownerAddress.trim(),
    ...(payload.receivePubkey?.trim()
      ? { receivePubkey: payload.receivePubkey.trim() }
      : {}),
  });
};

export const handleCloseIcxOrder = async (
  orderTx: string,
  rpcClient: Pick<RpcClient, 'icxCloseOrder'> = new RpcClient()
): Promise<string> => {
  if (!orderTx.trim()) {
    throw new Error('Order TX is required');
  }
  return rpcClient.icxCloseOrder(orderTx.trim());
};

export const handleFetchIcxHtlcsByOffer = async (
  offerTx: string,
  rpcClient: Pick<RpcClient, 'icxListHtlcs'> = new RpcClient()
): Promise<IcxHtlcItem[]> => {
  const cleanTx = offerTx.trim();
  if (!cleanTx) {
    return [];
  }
  const raw = await rpcClient.icxListHtlcs({ offerTx: cleanTx, limit: 50 });
  return normalizeIcxHtlcs(raw);
};
