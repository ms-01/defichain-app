export interface AddressInfoRpcClient {
  getaddressInfo?: (address: string) => Promise<{
    ismine?: boolean;
    solvable?: boolean;
    iswatchonly?: boolean;
  }>;
}

/**
 * Checks whether the active wallet holds a spendable/solvable signing script
 * for `address` (`ismine === true && solvable === true && !iswatchonly`).
 *
 * Addresses imported via `importprivkey` with a label can expose additional
 * destinations (such as uncompressed P2PKH) where `getaddressinfo` reports
 * `ismine: true, solvable: false`. Moving DFI to such an address via
 * `utxostoaccount` strands funds because subsequent DfTx signing fails.
 */
export const isSolvableWalletAddress = async (
  rpcClient: AddressInfoRpcClient | undefined,
  address: string
): Promise<boolean> => {
  const trimmed = (address || '').trim();
  if (!trimmed) {
    return false;
  }
  if (typeof rpcClient?.getaddressInfo !== 'function') {
    return true;
  }
  try {
    const info = await rpcClient.getaddressInfo(trimmed);
    return Boolean(
      info &&
        info.ismine === true &&
        info.solvable === true &&
        info.iswatchonly !== true
    );
  } catch {
    return false;
  }
};

/**
 * Filters a list of candidate wallet addresses down to unique addresses that
 * the wallet can sign for (`ismine: true, solvable: true`), preserving order.
 */
export const filterSolvableAddresses = async (
  rpcClient: AddressInfoRpcClient | undefined,
  addresses: string[],
  concurrency = 6
): Promise<string[]> => {
  const unique = Array.from(
    new Set(
      addresses
        .map((a) => (typeof a === 'string' ? a.trim() : ''))
        .filter(Boolean)
    )
  );
  if (unique.length === 0) {
    return [];
  }
  if (typeof rpcClient?.getaddressInfo !== 'function') {
    return unique;
  }

  const solvable: string[] = [];
  const batchSize = Math.max(1, concurrency);
  for (let i = 0; i < unique.length; i += batchSize) {
    const chunk = unique.slice(i, i + batchSize);
    const checks = await Promise.all(
      chunk.map((addr) => isSolvableWalletAddress(rpcClient, addr))
    );
    chunk.forEach((addr, idx) => {
      if (checks[idx]) {
        solvable.push(addr);
      }
    });
  }
  return solvable;
};

/**
 * Verifies that the wallet can sign for `address` before performing any
 * state-mutating RPC (such as `utxostoaccount` or `createvault`).
 */
export const assertSolvableWalletAddress = async (
  rpcClient: AddressInfoRpcClient | undefined,
  address: string
): Promise<void> => {
  const ok = await isSolvableWalletAddress(rpcClient, address);
  if (!ok) {
    throw new Error(
      `Address ${address} cannot be signed by this wallet (solvable=false). Please select another address or create a new receiving address.`
    );
  }
};
