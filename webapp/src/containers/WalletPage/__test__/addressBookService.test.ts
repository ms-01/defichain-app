import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetNetworkType = vi.fn(() => 'regtest');
const mockIsValidDFCAddress = vi.fn((addr: string) => addr.length >= 26);
const mockIsValidAddress = vi.fn(async () => true);

vi.mock('../../../utils/utility', () => ({
  getNetworkType: () => mockGetNetworkType(),
  isValidDFCAddress: (addr: string) => mockIsValidDFCAddress(addr),
  isValidAddress: (addr: string) => mockIsValidAddress(addr),
}));

import {
  ADDRESS_BOOK_LABEL_MAX_LENGTH,
  ADDRESS_BOOK_NOTE_MAX_LENGTH,
  addAddressBookEntry,
  deleteAddressBookEntry,
  filterAddressBookEntries,
  getAddressBookStorageKey,
  isDuplicateAddress,
  loadAddressBook,
  resolveNetworkScope,
  updateAddressBookEntry,
  validateAddressBookAddress,
  validateAddressBookLabel,
  validateAddressBookNote,
} from '../addressBookService';

const SAMPLE_ADDR_1 = 'bcrt1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh';
const SAMPLE_ADDR_2 = 'bcrt1q9vza2e8x573nczrlzms0wvx3gsq29h8v4n0f2u';

describe('addressBookService', () => {
  beforeEach(() => {
    localStorage.clear();
    mockGetNetworkType.mockReturnValue('regtest');
    mockIsValidDFCAddress.mockImplementation((addr: string) => addr.length >= 26);
    mockIsValidAddress.mockResolvedValue(true);
  });

  it('normalizes network scope and isolates main, test, and regtest keys', () => {
    expect(getAddressBookStorageKey('main')).toBe('addressBook-main');
    expect(getAddressBookStorageKey('TEST')).toBe('addressBook-test');
    expect(getAddressBookStorageKey('RegTest')).toBe('addressBook-regtest');

    mockGetNetworkType.mockImplementation(() => {
      throw new Error('store unavailable');
    });
    expect(resolveNetworkScope()).toBe('main');

    addAddressBookEntry({ label: 'Main Addr', address: SAMPLE_ADDR_1 }, 'main');
    addAddressBookEntry({ label: 'Test Addr', address: SAMPLE_ADDR_1 }, 'test');
    addAddressBookEntry({ label: 'Reg Addr', address: SAMPLE_ADDR_2 }, 'regtest');

    expect(loadAddressBook('main').map((e) => e.label)).toEqual(['Main Addr']);
    expect(loadAddressBook('test').map((e) => e.label)).toEqual(['Test Addr']);
    expect(loadAddressBook('regtest').map((e) => e.label)).toEqual(['Reg Addr']);
  });

  it('supports add, update, and delete CRUD lifecycle', () => {
    const added = addAddressBookEntry(
      { label: '  Treasury  ', address: `  ${SAMPLE_ADDR_1}  `, note: '  Cold  ' },
      'regtest'
    );
    expect(added.label).toBe('Treasury');
    expect(added.address).toBe(SAMPLE_ADDR_1);
    expect(added.note).toBe('Cold');
    expect(added.network).toBe('regtest');

    const loaded = loadAddressBook('regtest');
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe(added.id);

    const updated = updateAddressBookEntry(
      added.id,
      { label: 'Treasury v2', address: SAMPLE_ADDR_1, note: 'Updated note' },
      'regtest'
    );
    expect(updated.label).toBe('Treasury v2');
    expect(updated.note).toBe('Updated note');
    expect(updated.createdAt).toBe(added.createdAt);

    const afterDelete = deleteAddressBookEntry(added.id, 'regtest');
    expect(afterDelete).toEqual([]);
    expect(loadAddressBook('regtest')).toEqual([]);
  });

  it('detects duplicate addresses on add and edit while allowing self-edit', () => {
    const first = addAddressBookEntry(
      { label: 'Alice', address: SAMPLE_ADDR_1 },
      'regtest'
    );
    const second = addAddressBookEntry(
      { label: 'Bob', address: SAMPLE_ADDR_2 },
      'regtest'
    );

    const entries = loadAddressBook('regtest');
    expect(isDuplicateAddress(entries, SAMPLE_ADDR_1)).toBe(true);
    expect(isDuplicateAddress(entries, ` ${SAMPLE_ADDR_1} `, first.id)).toBe(false);
    expect(isDuplicateAddress(entries, SAMPLE_ADDR_1, second.id)).toBe(true);

    expect(() =>
      addAddressBookEntry({ label: 'Dup', address: SAMPLE_ADDR_1 }, 'regtest')
    ).toThrow('addressDuplicate');

    expect(() =>
      updateAddressBookEntry(
        second.id,
        { label: 'Bob', address: SAMPLE_ADDR_1 },
        'regtest'
      )
    ).toThrow('addressDuplicate');
  });

  it('validates label and note lengths', () => {
    expect(validateAddressBookLabel('')).toBe('labelRequired');
    expect(validateAddressBookLabel('   ')).toBe('labelRequired');
    expect(
      validateAddressBookLabel('a'.repeat(ADDRESS_BOOK_LABEL_MAX_LENGTH))
    ).toBeNull();
    expect(
      validateAddressBookLabel('a'.repeat(ADDRESS_BOOK_LABEL_MAX_LENGTH + 1))
    ).toBe('labelTooLong');

    expect(validateAddressBookNote(undefined)).toBeNull();
    expect(
      validateAddressBookNote('n'.repeat(ADDRESS_BOOK_NOTE_MAX_LENGTH))
    ).toBeNull();
    expect(
      validateAddressBookNote('n'.repeat(ADDRESS_BOOK_NOTE_MAX_LENGTH + 1))
    ).toBe('noteTooLong');
  });

  it('validates addresses asynchronously and handles rejected RPC promises', async () => {
    const existing = [
      addAddressBookEntry({ label: 'Alice', address: SAMPLE_ADDR_1 }, 'regtest'),
    ];

    expect(await validateAddressBookAddress('', existing)).toBe('addressRequired');
    expect(await validateAddressBookAddress(SAMPLE_ADDR_1, existing)).toBe(
      'addressDuplicate'
    );
    expect(
      await validateAddressBookAddress(SAMPLE_ADDR_1, existing, existing[0].id)
    ).toBeNull();

    expect(await validateAddressBookAddress('short', existing)).toBe(
      'addressInvalid'
    );

    mockIsValidAddress.mockResolvedValueOnce(false);
    expect(await validateAddressBookAddress(SAMPLE_ADDR_2, existing)).toBe(
      'addressInvalid'
    );

    mockIsValidAddress.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    expect(await validateAddressBookAddress(SAMPLE_ADDR_2, existing)).toBe(
      'addressInvalid'
    );
  });

  it('recovers gracefully from malformed localStorage payloads', () => {
    const key = getAddressBookStorageKey('regtest');
    localStorage.setItem(key, '{not-valid-json');
    expect(loadAddressBook('regtest')).toEqual([]);

    localStorage.setItem(key, JSON.stringify({ not: 'an-array' }));
    expect(loadAddressBook('regtest')).toEqual([]);

    localStorage.setItem(
      key,
      JSON.stringify([
        { id: 'bad' },
        {
          id: 'good-1',
          label: 'Valid',
          address: SAMPLE_ADDR_1,
          network: 'regtest',
          createdAt: 1,
          updatedAt: 2,
        },
      ])
    );
    expect(loadAddressBook('regtest')).toHaveLength(1);
    expect(loadAddressBook('regtest')[0].id).toBe('good-1');
  });

  it('filters entries case-insensitively across label, address, and note', () => {
    const entries = [
      addAddressBookEntry(
        { label: 'Alice Vault', address: SAMPLE_ADDR_1, note: 'Savings' },
        'regtest'
      ),
      addAddressBookEntry(
        { label: 'Bob Hot', address: SAMPLE_ADDR_2, note: 'Daily' },
        'regtest'
      ),
    ];

    expect(filterAddressBookEntries(entries, '')).toHaveLength(2);
    expect(filterAddressBookEntries(entries, 'alice')).toHaveLength(1);
    expect(filterAddressBookEntries(entries, '9vza2e8')).toHaveLength(1);
    expect(filterAddressBookEntries(entries, 'SAVINGS')).toHaveLength(1);
    expect(filterAddressBookEntries(entries, 'nonexistent')).toHaveLength(0);
  });
});
