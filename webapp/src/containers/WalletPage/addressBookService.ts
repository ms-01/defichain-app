import { ADDRESS_BOOK } from '../../constants';
import PersistentStore from '../../utils/persistentStore';
import {
  getNetworkType,
  isValidAddress,
  isValidDFCAddress,
} from '../../utils/utility';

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
