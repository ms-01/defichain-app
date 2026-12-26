import PersistentStore from '../../utils/persistentStore';

export const HIDDEN_WALLET_ADDRESSES_PREFIX = 'hiddenWalletAddresses';

export function getHiddenWalletAddressesKey(networkScope: string): string {
  const normalized = (networkScope || 'main').trim().toLowerCase();
  return `${HIDDEN_WALLET_ADDRESSES_PREFIX}-${normalized}`;
}

export function readHiddenWalletAddresses(networkScope: string): string[] {
  const key = getHiddenWalletAddressesKey(networkScope);
  const raw = PersistentStore.get(key);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return Array.from(
      new Set(
        parsed
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
      )
    );
  } catch {
    return [];
  }
}

export function writeHiddenWalletAddresses(
  addresses: string[],
  networkScope: string
): void {
  const key = getHiddenWalletAddressesKey(networkScope);
  const normalized = Array.from(
    new Set(addresses.map((a) => String(a || '').trim()).filter(Boolean))
  );
  PersistentStore.set(key, normalized);
}
