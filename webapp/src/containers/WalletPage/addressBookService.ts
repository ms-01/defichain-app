import { ADDRESS_BOOK } from '../../constants';
import PersistentStore from '../../utils/persistentStore';
import RpcClient from '../../utils/rpc-client';
import {
  getErrorMessage,
  getNetworkType,
  isValidAddress,
  isValidDFCAddress,
} from '../../utils/utility';
import {
  getHiddenWalletAddressesKey,
  readHiddenWalletAddresses,
  writeHiddenWalletAddresses,
} from './hiddenAddressStore';

export const ADDRESS_BOOK_LABEL_MAX_LENGTH = 40;
export const ADDRESS_BOOK_NOTE_MAX_LENGTH = 200;

export interface AddressBookEntry {
  id: string;
  label: string;
  address: string;
  note?: string;
  network: string;
  createdAt: number;
  updatedAt: number;
}

export interface WalletAddressEntry {
  address: string;
  label: string;
  receivedAmount: number;
  tokenBalances: string[];
  source: 'receiving' | 'account';
  isHidden?: boolean;
}

export interface LoadOwnWalletAddressesOptions {
  includeHidden?: boolean;
  network?: string;
}

export interface WalletAddressLoadResult {
  addresses: WalletAddressEntry[];
  error: string;
}

export interface WalletAddressRpcClient {
  getListreceivedAddress: (
    minConf?: number,
    allAddresses?: boolean
  ) => Promise<any[]>;
  listMineAccountsBySymbol: (limit?: number) => Promise<any[]>;
  getNewAddress: (label: string, addressType?: string) => Promise<string>;
  setLabel: (address: string, label: string) => Promise<any>;
  getaddressInfo?: (address: string) => Promise<{ pubkey?: string; [key: string]: any }>;
}

const FORMAT_PRIORITY: Record<AddressFormatType, number> = {
  bech32: 0,
  p2sh: 1,
  legacy: 2,
  evm: 3,
  unknown: 4,
};

const getPubkeyCanonicalKey = (pubkey?: string): string => {
  const hex = String(pubkey || '').trim().toLowerCase();
  if ((hex.startsWith('02') || hex.startsWith('03')) && hex.length === 66) {
    return hex.slice(2, 66);
  }
  if (hex.startsWith('04') && hex.length === 130) {
    return hex.slice(2, 66);
  }
  return hex;
};

/**
 * DeFiChain's legacy keypool `getnewaddress` registers LEGACY (uncompressed),
 * BECH32 (compressed), and ERC55 entries for the same key. Collapse siblings
 * sharing the same secp256k1 X-coordinate into one row, keeping whichever
 * entry holds funds (or the highest-priority format: bech32 > p2sh > legacy).
 */
export async function deduplicateWalletAddressesByKey(
  entries: WalletAddressEntry[],
  rpcClient: WalletAddressRpcClient
): Promise<WalletAddressEntry[]> {
  if (entries.length <= 1 || typeof rpcClient.getaddressInfo !== 'function') {
    return entries;
  }

  const infoResults = await Promise.allSettled(
    entries.map((entry) => rpcClient.getaddressInfo!(entry.address))
  );

  const groups = new Map<string, WalletAddressEntry[]>();
  entries.forEach((entry, idx) => {
    const res = infoResults[idx];
    const pubkey =
      res.status === 'fulfilled' ? res.value?.pubkey : undefined;
    const canonical = getPubkeyCanonicalKey(pubkey);
    const key = canonical ? `key:${canonical}` : `addr:${entry.address}`;
    const list = groups.get(key) || [];
    list.push(entry);
    groups.set(key, list);
  });

  const merged: WalletAddressEntry[] = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      merged.push(group[0]);
      continue;
    }

    const sorted = [...group].sort((a, b) => {
      const aHasFunds = a.tokenBalances.length > 0 || a.receivedAmount > 0;
      const bHasFunds = b.tokenBalances.length > 0 || b.receivedAmount > 0;
      if (aHasFunds !== bHasFunds) {
        return aHasFunds ? -1 : 1;
      }
      return (
        FORMAT_PRIORITY[detectAddressFormat(a.address)] -
        FORMAT_PRIORITY[detectAddressFormat(b.address)]
      );
    });

    const primary = { ...sorted[0] };
    const seenChips = new Set(primary.tokenBalances);
    let totalReceived = primary.receivedAmount;
    let label = primary.label;

    for (let i = 1; i < sorted.length; i += 1) {
      const sibling = sorted[i];
      if (!label && sibling.label) {
        label = sibling.label;
      }
      totalReceived += sibling.receivedAmount;
      for (const chip of sibling.tokenBalances) {
        if (!seenChips.has(chip)) {
          seenChips.add(chip);
          primary.tokenBalances.push(chip);
        }
      }
    }

    primary.label = label;
    primary.receivedAmount = totalReceived;
    merged.push(primary);
  }

  return merged;
}

export interface AddressBookInput {
  label: string;
  address: string;
  note?: string;
}

export type AddressBookValidationError =
  | 'labelRequired'
  | 'labelTooLong'
  | 'noteTooLong'
  | 'addressRequired'
  | 'addressInvalid'
  | 'addressDuplicate';

export function resolveNetworkScope(network?: string): string {
  if (network && network.trim()) {
    return network.trim().toLowerCase();
  }
  try {
    const resolved = getNetworkType();
    return (resolved || 'main').trim().toLowerCase();
  } catch {
    return 'main';
  }
}

export function getAddressBookStorageKey(network?: string): string {
  return `${ADDRESS_BOOK}-${resolveNetworkScope(network)}`;
}

export function getHiddenWalletAddressesStorageKey(network?: string): string {
  return getHiddenWalletAddressesKey(resolveNetworkScope(network));
}

export function loadHiddenWalletAddresses(network?: string): string[] {
  return readHiddenWalletAddresses(resolveNetworkScope(network));
}

export function saveHiddenWalletAddresses(
  addresses: string[],
  network?: string
): void {
  writeHiddenWalletAddresses(addresses, resolveNetworkScope(network));
}

export function hideWalletAddress(address: string, network?: string): string[] {
  const trimmed = String(address || '').trim();
  const current = loadHiddenWalletAddresses(network);
  if (!trimmed || current.includes(trimmed)) {
    return current;
  }
  const next = [...current, trimmed];
  saveHiddenWalletAddresses(next, network);
  return next;
}

export function unhideWalletAddress(
  address: string,
  network?: string
): string[] {
  const trimmed = String(address || '').trim();
  const current = loadHiddenWalletAddresses(network);
  const next = current.filter((a) => a !== trimmed);
  saveHiddenWalletAddresses(next, network);
  return next;
}

function isValidEntryShape(value: unknown): value is AddressBookEntry {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.label === 'string' &&
    candidate.label.trim().length > 0 &&
    typeof candidate.address === 'string' &&
    candidate.address.trim().length > 0 &&
    typeof candidate.network === 'string' &&
    typeof candidate.createdAt === 'number' &&
    typeof candidate.updatedAt === 'number' &&
    (candidate.note === undefined || typeof candidate.note === 'string')
  );
}

export function loadAddressBook(network?: string): AddressBookEntry[] {
  const key = getAddressBookStorageKey(network);
  const raw = PersistentStore.get(key);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isValidEntryShape);
  } catch {
    return [];
  }
}

export function saveAddressBook(
  entries: AddressBookEntry[],
  network?: string
): void {
  const key = getAddressBookStorageKey(network);
  PersistentStore.set(key, entries);
}

export function validateAddressBookLabel(
  label: string
): AddressBookValidationError | null {
  const trimmed = label.trim();
  if (!trimmed) {
    return 'labelRequired';
  }
  if (trimmed.length > ADDRESS_BOOK_LABEL_MAX_LENGTH) {
    return 'labelTooLong';
  }
  return null;
}

export function validateAddressBookNote(
  note?: string
): AddressBookValidationError | null {
  if (!note) {
    return null;
  }
  if (note.trim().length > ADDRESS_BOOK_NOTE_MAX_LENGTH) {
    return 'noteTooLong';
  }
  return null;
}

export function isDuplicateAddress(
  entries: AddressBookEntry[],
  address: string,
  excludeId?: string
): boolean {
  const target = address.trim();
  if (!target) {
    return false;
  }
  return entries.some(
    (entry) => entry.address.trim() === target && entry.id !== excludeId
  );
}

export async function validateAddressBookAddress(
  address: string,
  entries: AddressBookEntry[],
  excludeId?: string
): Promise<AddressBookValidationError | null> {
  const trimmed = address.trim();
  if (!trimmed) {
    return 'addressRequired';
  }
  if (isDuplicateAddress(entries, trimmed, excludeId)) {
    return 'addressDuplicate';
  }
  if (!isValidDFCAddress(trimmed)) {
    return 'addressInvalid';
  }
  try {
    const valid = await isValidAddress(trimmed);
    return valid ? null : 'addressInvalid';
  } catch {
    return 'addressInvalid';
  }
}

function generateEntryId(): string {
  return `ab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function addAddressBookEntry(
  input: AddressBookInput,
  network?: string
): AddressBookEntry {
  const scope = resolveNetworkScope(network);
  const label = input.label.trim();
  const address = input.address.trim();
  const note = input.note?.trim() || undefined;

  const labelError = validateAddressBookLabel(label);
  if (labelError) {
    throw new Error(labelError);
  }
  const noteError = validateAddressBookNote(note);
  if (noteError) {
    throw new Error(noteError);
  }
  if (!address) {
    throw new Error('addressRequired');
  }

  const entries = loadAddressBook(scope);
  if (isDuplicateAddress(entries, address)) {
    throw new Error('addressDuplicate');
  }

  const now = Date.now();
  const newEntry: AddressBookEntry = {
    id: generateEntryId(),
    label,
    address,
    ...(note ? { note } : {}),
    network: scope,
    createdAt: now,
    updatedAt: now,
  };

  saveAddressBook([...entries, newEntry], scope);
  return newEntry;
}

export function updateAddressBookEntry(
  id: string,
  input: AddressBookInput,
  network?: string
): AddressBookEntry {
  const scope = resolveNetworkScope(network);
  const label = input.label.trim();
  const address = input.address.trim();
  const note = input.note?.trim() || undefined;

  const labelError = validateAddressBookLabel(label);
  if (labelError) {
    throw new Error(labelError);
  }
  const noteError = validateAddressBookNote(note);
  if (noteError) {
    throw new Error(noteError);
  }
  if (!address) {
    throw new Error('addressRequired');
  }

  const entries = loadAddressBook(scope);
  const index = entries.findIndex((entry) => entry.id === id);
  if (index === -1) {
    throw new Error('entryNotFound');
  }
  if (isDuplicateAddress(entries, address, id)) {
    throw new Error('addressDuplicate');
  }

  const existing = entries[index];
  const updated: AddressBookEntry = {
    id: existing.id,
    label,
    address,
    ...(note ? { note } : {}),
    network: scope,
    createdAt: existing.createdAt,
    updatedAt: Date.now(),
  };

  const nextEntries = [...entries];
  nextEntries[index] = updated;
  saveAddressBook(nextEntries, scope);
  return updated;
}

export function deleteAddressBookEntry(
  id: string,
  network?: string
): AddressBookEntry[] {
  const scope = resolveNetworkScope(network);
  const entries = loadAddressBook(scope);
  const nextEntries = entries.filter((entry) => entry.id !== id);
  saveAddressBook(nextEntries, scope);
  return nextEntries;
}

export function filterAddressBookEntries(
  entries: AddressBookEntry[],
  query: string
): AddressBookEntry[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return entries;
  }
  return entries.filter((entry) => {
    const labelMatch = entry.label.toLowerCase().includes(normalized);
    const addressMatch = entry.address.toLowerCase().includes(normalized);
    const noteMatch = (entry.note || '').toLowerCase().includes(normalized);
    return labelMatch || addressMatch || noteMatch;
  });
}

export function validateOptionalAddressLabel(
  label?: string
): AddressBookValidationError | null {
  if (!label) {
    return null;
  }
  if (label.trim().length > ADDRESS_BOOK_LABEL_MAX_LENGTH) {
    return 'labelTooLong';
  }
  return null;
}

export function formatAccountBalanceChip(rawAmount: string): string {
  const trimmed = String(rawAmount || '').trim();
  if (!trimmed) {
    return '';
  }
  const atIdx = trimmed.indexOf('@');
  if (atIdx === -1) {
    return trimmed;
  }
  const amountPart = trimmed.slice(0, atIdx).trim();
  const symbolPart = trimmed.slice(atIdx + 1).trim();
  const num = Number(amountPart);
  if (!Number.isFinite(num)) {
    return symbolPart ? `${amountPart} ${symbolPart}` : amountPart;
  }
  const abs = Math.abs(num);
  const maxFrac = abs >= 1 ? 2 : abs >= 0.001 ? 6 : 8;
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxFrac,
  });
  return symbolPart ? `${formatted} ${symbolPart}` : formatted;
}

export async function loadOwnWalletAddresses(
  rpcClient: WalletAddressRpcClient = new RpcClient(),
  options?: LoadOwnWalletAddressesOptions
): Promise<WalletAddressLoadResult> {
  const [receivedRes, accountsRes] = await Promise.allSettled([
    rpcClient.getListreceivedAddress(0, true),
    rpcClient.listMineAccountsBySymbol(1000),
  ]);

  if (receivedRes.status === 'rejected' && accountsRes.status === 'rejected') {
    const err =
      receivedRes.reason || accountsRes.reason || new Error('RPC unavailable');
    return {
      addresses: [],
      error: getErrorMessage(err) || String(err),
    };
  }

  const hiddenSet = new Set(loadHiddenWalletAddresses(options?.network));
  const map = new Map<string, WalletAddressEntry>();

  if (receivedRes.status === 'fulfilled' && Array.isArray(receivedRes.value)) {
    for (const item of receivedRes.value) {
      const address = String(item?.address || '').trim();
      if (!address) {
        continue;
      }
      const receivedAmount = Number(item?.amount ?? 0);
      map.set(address, {
        address,
        label: String(item?.label || '').trim(),
        receivedAmount: Number.isFinite(receivedAmount) ? receivedAmount : 0,
        tokenBalances: [],
        source: 'receiving',
        isHidden: false,
      });
    }
  }

  if (accountsRes.status === 'fulfilled' && Array.isArray(accountsRes.value)) {
    for (const acc of accountsRes.value) {
      const owner = String(acc?.owner || '').trim();
      if (!owner) {
        continue;
      }
      const chip = formatAccountBalanceChip(String(acc?.amount || ''));
      const existing = map.get(owner);
      if (existing) {
        if (chip && !existing.tokenBalances.includes(chip)) {
          existing.tokenBalances.push(chip);
        }
      } else {
        map.set(owner, {
          address: owner,
          label: '',
          receivedAmount: 0,
          tokenBalances: chip ? [chip] : [],
          source: 'account',
          isHidden: false,
        });
      }
    }
  }

  const deduped = await deduplicateWalletAddressesByKey(
    Array.from(map.values()),
    rpcClient
  );

  // Never hide addresses that actively hold token balances
  for (const entry of deduped) {
    entry.isHidden =
      entry.tokenBalances.length === 0 && hiddenSet.has(entry.address);
  }

  const allAddresses = deduped.sort((a, b) => {
    if (Boolean(a.isHidden) !== Boolean(b.isHidden)) {
      return a.isHidden ? 1 : -1;
    }
    const aHasFunds = a.tokenBalances.length > 0 || a.receivedAmount > 0;
    const bHasFunds = b.tokenBalances.length > 0 || b.receivedAmount > 0;
    if (aHasFunds !== bHasFunds) {
      return aHasFunds ? -1 : 1;
    }
    const aHasLabel = Boolean(a.label);
    const bHasLabel = Boolean(b.label);
    if (aHasLabel !== bHasLabel) {
      return aHasLabel ? -1 : 1;
    }
    if (a.label && b.label && a.label !== b.label) {
      return a.label.localeCompare(b.label);
    }
    return a.address.localeCompare(b.address);
  });

  const addresses = options?.includeHidden
    ? allAddresses
    : allAddresses.filter((entry) => !entry.isHidden);

  return {
    addresses,
    error: '',
  };
}

export type NewWalletAddressType = 'bech32' | 'p2sh-segwit' | 'legacy';

export async function createOwnWalletAddress(
  label: string = '',
  rpcClient: WalletAddressRpcClient = new RpcClient(),
  addressType: NewWalletAddressType = 'bech32'
): Promise<string> {
  const trimmed = label.trim();
  const labelError = validateOptionalAddressLabel(trimmed);
  if (labelError) {
    throw new Error(labelError);
  }
  return rpcClient.getNewAddress(trimmed, addressType);
}

export async function updateOwnWalletAddressLabel(
  address: string,
  label: string,
  rpcClient: WalletAddressRpcClient = new RpcClient()
): Promise<void> {
  const trimmedAddress = address.trim();
  if (!trimmedAddress) {
    throw new Error('addressRequired');
  }
  const trimmedLabel = label.trim();
  const labelError = validateOptionalAddressLabel(trimmedLabel);
  if (labelError) {
    throw new Error(labelError);
  }
  await rpcClient.setLabel(trimmedAddress, trimmedLabel);
}

export type AddressFormatType =
  | 'bech32'
  | 'p2sh'
  | 'legacy'
  | 'evm'
  | 'unknown';

export function detectAddressFormat(address: string): AddressFormatType {
  const trimmed = String(address || '').trim();
  if (!trimmed) {
    return 'unknown';
  }
  const lower = trimmed.toLowerCase();
  if (/^0x[0-9a-f]{40}$/.test(lower)) {
    return 'evm';
  }
  if (
    lower.startsWith('df1') ||
    lower.startsWith('tf1') ||
    lower.startsWith('bcrt1') ||
    lower.startsWith('bc1') ||
    lower.startsWith('tb1')
  ) {
    return 'bech32';
  }
  const first = trimmed[0];
  if (first === 'd' || first === 't' || first === '2') {
    return 'p2sh';
  }
  if (first === '8' || first === '7' || first === 'm' || first === 'n') {
    return 'legacy';
  }
  return 'unknown';
}

export function getAddressFormatLabel(format: AddressFormatType): string {
  switch (format) {
    case 'bech32':
      return 'Bech32';
    case 'p2sh':
      return 'P2SH';
    case 'legacy':
      return 'Legacy';
    case 'evm':
      return 'EVM';
    default:
      return '';
  }
}

export function filterWalletAddresses(
  entries: WalletAddressEntry[],
  query: string
): WalletAddressEntry[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return entries;
  }
  return entries.filter((entry) => {
    const labelMatch = entry.label.toLowerCase().includes(normalized);
    const addressMatch = entry.address.toLowerCase().includes(normalized);
    const tokenMatch = entry.tokenBalances.some((t) =>
      t.toLowerCase().includes(normalized)
    );
    return labelMatch || addressMatch || tokenMatch;
  });
}
