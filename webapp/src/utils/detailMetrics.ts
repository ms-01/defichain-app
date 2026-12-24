import BigNumber from 'bignumber.js';

export interface PriceRatios {
  aPerB: string;
  bPerA: string;
}

export interface PoolShareMetrics {
  sharePercentage: string;
  pooledA: string;
  pooledB: string;
}

export interface TokenStatusTags {
  isDAT: boolean;
  isLPS: boolean;
  labelKey: 'dat' | 'lps' | 'dct';
}

const toFiniteBigNumber = (value: unknown): BigNumber | null => {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value === 'boolean') {
    return null;
  }
  const bn = new BigNumber(value as BigNumber.Value);
  if (!bn.isFinite()) {
    return null;
  }
  return bn;
};

/**
 * Splits a pool pair symbol like "BTC-DFI" into token A/B symbols.
 * Returns empty strings when symbol is missing or malformed.
 */
export const splitPoolSymbol = (
  symbol?: string
): { tokenA: string; tokenB: string } => {
  if (typeof symbol !== 'string' || !symbol.trim()) {
    return { tokenA: '', tokenB: '' };
  }
  const parts = symbol.split('-');
  return {
    tokenA: (parts[0] || '').trim(),
    tokenB: (parts.slice(1).join('-') || '').trim(),
  };
};

/**
 * Parses `gettokenbalances` entries of the form "<amount>@<idOrSymbol>"
 * and sums matching entries for the given token symbol/symbolKey/id.
 */
export const parseTokenBalance = (
  balances: unknown,
  symbolKey?: string,
  tokenId?: string
): BigNumber => {
  if (!Array.isArray(balances) || balances.length === 0) {
    return new BigNumber(0);
  }
  const targets = new Set<string>();
  if (symbolKey && symbolKey.trim()) {
    targets.add(symbolKey.trim());
  }
  if (tokenId && tokenId.trim()) {
    targets.add(tokenId.trim());
  }
  if (targets.size === 0) {
    return new BigNumber(0);
  }

  let total = new BigNumber(0);
  for (const entry of balances) {
    if (typeof entry !== 'string') {
      continue;
    }
    const separatorIdx = entry.indexOf('@');
    if (separatorIdx <= 0) {
      continue;
    }
    const amountStr = entry.slice(0, separatorIdx).trim();
    const tokenKey = entry.slice(separatorIdx + 1).trim();
    if (!targets.has(tokenKey)) {
      continue;
    }
    const amount = toFiniteBigNumber(amountStr);
    if (amount && amount.gte(0)) {
      total = total.plus(amount);
    }
  }
  return total;
};

/**
 * Calculates reserve price ratios:
 * - aPerB = reserveA / reserveB (amount of Token A per 1 Token B)
 * - bPerA = reserveB / reserveA (amount of Token B per 1 Token A)
 * Returns null if either reserve is missing, invalid, or <= 0.
 */
export const calculatePriceRatios = (
  reserveA: unknown,
  reserveB: unknown,
  decimals = 8
): PriceRatios | null => {
  const resA = toFiniteBigNumber(reserveA);
  const resB = toFiniteBigNumber(reserveB);
  if (!resA || !resB || resA.lte(0) || resB.lte(0)) {
    return null;
  }
  return {
    aPerB: resA.div(resB).toFixed(decimals),
    bPerA: resB.div(resA).toFixed(decimals),
  };
};

/**
 * Calculates a user's LP share percentage and estimated underlying reserves
 * from local RPC values (`userLpAmount`, `totalLiquidity`, `reserveA`, `reserveB`).
 */
export const calculatePoolShareMetrics = (
  userLpAmount: unknown,
  totalLiquidity: unknown,
  reserveA: unknown,
  reserveB: unknown,
  decimals = 8
): PoolShareMetrics => {
  const zero = new BigNumber(0).toFixed(decimals);
  const lp = toFiniteBigNumber(userLpAmount);
  const total = toFiniteBigNumber(totalLiquidity);
  const resA = toFiniteBigNumber(reserveA);
  const resB = toFiniteBigNumber(reserveB);

  if (!lp || !total || lp.lte(0) || total.lte(0)) {
    return {
      sharePercentage: zero,
      pooledA: zero,
      pooledB: zero,
    };
  }

  const ratio = lp.div(total);
  return {
    sharePercentage: ratio.times(100).toFixed(decimals),
    pooledA: resA && resA.gt(0) ? ratio.times(resA).toFixed(decimals) : zero,
    pooledB: resB && resB.gt(0) ? ratio.times(resB).toFixed(decimals) : zero,
  };
};

/**
 * Converts a decimal commission rate (e.g. 0.002) to a percentage string (e.g. "0.20%").
 */
export const formatCommissionRate = (
  commission: unknown,
  decimals = 2
): string => {
  const bn = toFiniteBigNumber(commission);
  if (!bn || bn.lt(0)) {
    return '-';
  }
  return `${bn.times(100).toFixed(decimals)}%`;
};

/**
 * Formats a numeric metric value to fixed decimals, returning '-' when unavailable.
 */
export const formatMetricValue = (
  value: unknown,
  decimals = 8,
  fallback = '-'
): string => {
  const bn = toFiniteBigNumber(value);
  if (!bn) {
    return fallback;
  }
  return bn.toFixed(decimals);
};

/**
 * Derives DAT/LPS/DCT status flags and translation label key from RPC token metadata.
 */
export const getTokenStatusTags = (tokenInfo: any): TokenStatusTags => {
  const isLPS = Boolean(tokenInfo?.isLPS);
  const isDAT = Boolean(tokenInfo?.isDAT);
  if (isLPS) {
    return { isDAT, isLPS, labelKey: 'lps' };
  }
  if (isDAT) {
    return { isDAT, isLPS, labelKey: 'dat' };
  }
  return { isDAT, isLPS, labelKey: 'dct' };
};
