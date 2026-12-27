import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetNetworkType = vi.fn(() => 'regtest');
const mockIsValidDFCAddress = vi.fn((addr: string) => addr.length >= 26);
const mockIsValidAddress = vi.fn(async (_addr?: string) => true);

vi.mock('../../../utils/utility', () => ({
  getErrorMessage: (err: any) => err?.message || String(err),
  getNetworkType: () => mockGetNetworkType(),
  isValidDFCAddress: (addr: string) => mockIsValidDFCAddress(addr),
  isValidAddress: (addr: string) => mockIsValidAddress(addr),
}));

import {
  ADDRESS_BOOK_LABEL_MAX_LENGTH,
  ADDRESS_BOOK_NOTE_MAX_LENGTH,
  addAddressBookEntry,
  createOwnWalletAddress,
  deleteAddressBookEntry,
  detectAddressFormat,
  filterAddressBookEntries,
  filterWalletAddresses,
  formatAccountBalanceChip,
  getAddressFormatLabel,
  getAddressBookStorageKey,
  getHiddenWalletAddressesStorageKey,
  hideWalletAddress,
  isDuplicateAddress,
  loadAddressBook,
  loadHiddenWalletAddresses,
  loadOwnWalletAddresses,
  resolveNetworkScope,
  unhideWalletAddress,
  updateAddressBookEntry,
  updateOwnWalletAddressLabel,
  validateAddressBookAddress,
  validateAddressBookLabel,
  validateAddressBookNote,
  validateOptionalAddressLabel,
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

  it('merges receiving addresses and mine account token balances without duplicates', async () => {
    const rpcClient = {
      getListreceivedAddress: vi.fn().mockResolvedValue([
        { address: SAMPLE_ADDR_1, label: 'Vault Owner', amount: 12.5 },
        { address: SAMPLE_ADDR_2, label: '', amount: 0 },
      ]),
      listMineAccountsBySymbol: vi.fn().mockResolvedValue([
        { owner: SAMPLE_ADDR_1, amount: '100.00000000@DUSD' },
        { owner: SAMPLE_ADDR_1, amount: '0.00050000@BTC' },
        {
          owner: 'bcrt1qm8afjayussf0uryqf66ppng0p47l6ml09uj28g',
          amount: '5.00000000@DFI',
        },
      ]),
      getNewAddress: vi.fn(),
      setLabel: vi.fn(),
    };

    const result = await loadOwnWalletAddresses(rpcClient);
    expect(result.error).toBe('');
    expect(result.addresses).toHaveLength(3);

    const addr1 = result.addresses.find((a) => a.address === SAMPLE_ADDR_1);
    expect(addr1).toEqual({
      address: SAMPLE_ADDR_1,
      label: 'Vault Owner',
      receivedAmount: 12.5,
      tokenBalances: ['100.00 DUSD', '0.0005 BTC'],
      source: 'receiving',
      isHidden: false,
    });

    const accOnly = result.addresses.find(
      (a) => a.address === 'bcrt1qm8afjayussf0uryqf66ppng0p47l6ml09uj28g'
    );
    expect(accOnly).toEqual({
      address: 'bcrt1qm8afjayussf0uryqf66ppng0p47l6ml09uj28g',
      label: '',
      receivedAmount: 0,
      tokenBalances: ['5.00 DFI'],
      source: 'account',
      isHidden: false,
    });
  });

  it('returns error result when both wallet RPCs reject', async () => {
    const rpcClient = {
      getListreceivedAddress: vi
        .fn()
        .mockRejectedValue(new Error('ECONNREFUSED')),
      listMineAccountsBySymbol: vi
        .fn()
        .mockRejectedValue(new Error('ECONNREFUSED')),
      getNewAddress: vi.fn(),
      setLabel: vi.fn(),
    };

    const result = await loadOwnWalletAddresses(rpcClient);
    expect(result.addresses).toEqual([]);
    expect(result.error).toContain('ECONNREFUSED');
  });

  it('creates new wallet addresses and updates labels with length validation', async () => {
    const rpcClient = {
      getListreceivedAddress: vi.fn(),
      listMineAccountsBySymbol: vi.fn(),
      getNewAddress: vi.fn().mockResolvedValue(SAMPLE_ADDR_1),
      setLabel: vi.fn().mockResolvedValue(null),
    };

    expect(validateOptionalAddressLabel('')).toBeNull();
    expect(
      validateOptionalAddressLabel('x'.repeat(ADDRESS_BOOK_LABEL_MAX_LENGTH + 1))
    ).toBe('labelTooLong');

    const created = await createOwnWalletAddress('  Savings  ', rpcClient);
    expect(created).toBe(SAMPLE_ADDR_1);
    expect(rpcClient.getNewAddress).toHaveBeenCalledWith('Savings', 'bech32');

    await updateOwnWalletAddressLabel(SAMPLE_ADDR_1, '  Vault 1  ', rpcClient);
    expect(rpcClient.setLabel).toHaveBeenCalledWith(SAMPLE_ADDR_1, 'Vault 1');

    await expect(
      createOwnWalletAddress('a'.repeat(ADDRESS_BOOK_LABEL_MAX_LENGTH + 1), rpcClient)
    ).rejects.toThrow('labelTooLong');

    await expect(
      updateOwnWalletAddressLabel('', 'Valid', rpcClient)
    ).rejects.toThrow('addressRequired');
  });

  it('formats token balance chips and filters wallet addresses', () => {
    expect(formatAccountBalanceChip('1000.50000000@DUSD')).toBe('1,000.50 DUSD');
    expect(formatAccountBalanceChip('0.00002500@BTC')).toBe('0.000025 BTC');
    expect(formatAccountBalanceChip('')).toBe('');

    const entries = [
      {
        address: SAMPLE_ADDR_1,
        label: 'Vault Owner',
        receivedAmount: 10,
        tokenBalances: ['50.00 DUSD'],
        source: 'receiving' as const,
      },
      {
        address: SAMPLE_ADDR_2,
        label: '',
        receivedAmount: 0,
        tokenBalances: [],
        source: 'receiving' as const,
      },
    ];

    expect(filterWalletAddresses(entries, 'vault')).toHaveLength(1);
    expect(filterWalletAddresses(entries, 'dusd')).toHaveLength(1);
    expect(filterWalletAddresses(entries, '9vza2e8')).toHaveLength(1);
    expect(filterWalletAddresses(entries, 'none')).toHaveLength(0);
  });

  it('detects Bech32, P2SH, Legacy, and EVM address formats across networks', () => {
    expect(detectAddressFormat('df1qexamplebech32address000000000000000000')).toBe('bech32');
    expect(detectAddressFormat('tf1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjtest01')).toBe('bech32');
    expect(detectAddressFormat('bcrt1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh')).toBe('bech32');

    expect(detectAddressFormat('dExampleP2shAddress000000000000000')).toBe('p2sh');
    expect(detectAddressFormat('tTestP2shAddressExample1234567890')).toBe('p2sh');
    expect(detectAddressFormat('2N2JD6wb56AfK4tfmM6PwdVmoYk2dCKf4Br')).toBe('p2sh');

    expect(detectAddressFormat('8ExampleLegacyAddress0000000000000')).toBe('legacy');
    expect(detectAddressFormat('7TestLegacyAddressExample123456789')).toBe('legacy');
    expect(detectAddressFormat('mipcBbFg9gMiCh81Kj8tqqdgoZub1ZJRfn')).toBe('legacy');

    expect(detectAddressFormat('0x1234567890abcdef1234567890abcdef12345678')).toBe('evm');
    expect(detectAddressFormat('')).toBe('unknown');

    expect(getAddressFormatLabel('bech32')).toBe('Bech32');
    expect(getAddressFormatLabel('p2sh')).toBe('P2SH');
    expect(getAddressFormatLabel('legacy')).toBe('Legacy');
    expect(getAddressFormatLabel('evm')).toBe('EVM');
    expect(getAddressFormatLabel('unknown')).toBe('');
  });

  it('creates new wallet addresses with bech32 by default and forwards explicit types', async () => {
    const mockRpc = {
      getListreceivedAddress: vi.fn(),
      listMineAccountsBySymbol: vi.fn(),
      getNewAddress: vi.fn().mockResolvedValue('df1qmockgenerated00000000000000000000000000'),
      setLabel: vi.fn(),
    };
    await createOwnWalletAddress('  Savings  ', mockRpc);
    expect(mockRpc.getNewAddress).toHaveBeenLastCalledWith('Savings', 'bech32');

    await createOwnWalletAddress('Vault', mockRpc, 'legacy');
    expect(mockRpc.getNewAddress).toHaveBeenLastCalledWith('Vault', 'legacy');

    await createOwnWalletAddress('Compat', mockRpc, 'p2sh-segwit');
    expect(mockRpc.getNewAddress).toHaveBeenLastCalledWith('Compat', 'p2sh-segwit');
  });

  it('deduplicates compressed bech32 and uncompressed legacy addresses sharing the same key', async () => {
    const xCoord = 'a'.repeat(64);
    const compressed = `02${xCoord}`;
    const uncompressed = `04${xCoord}${'b'.repeat(64)}`;
    const mockRpc = {
      getListreceivedAddress: vi.fn().mockResolvedValue([
        { address: '8ExampleLegacyAddress0000000000000', label: '', amount: 0 },
        { address: 'df1qexamplebech32address000000000000000000', label: '', amount: 0 },
      ]),
      listMineAccountsBySymbol: vi.fn().mockResolvedValue([]),
      getNewAddress: vi.fn(),
      setLabel: vi.fn(),
      getaddressInfo: vi.fn().mockImplementation(async (addr: string) => ({
        pubkey: addr.startsWith('df1') ? compressed : uncompressed,
      })),
    };

    const res = await loadOwnWalletAddresses(mockRpc);
    expect(res.error).toBe('');
    expect(res.addresses).toHaveLength(1);
    expect(res.addresses[0].address).toBe('df1qexamplebech32address000000000000000000');
  });

  it('hides and restores empty wallet addresses per network while keeping addresses with token balances visible', async () => {
    expect(getHiddenWalletAddressesStorageKey('main')).toBe(
      'hiddenWalletAddresses-main'
    );
    expect(loadHiddenWalletAddresses('regtest')).toEqual([]);

    hideWalletAddress(SAMPLE_ADDR_2, 'regtest');
    hideWalletAddress(SAMPLE_ADDR_1, 'regtest');
    expect(loadHiddenWalletAddresses('regtest')).toEqual([
      SAMPLE_ADDR_2,
      SAMPLE_ADDR_1,
    ]);

    const rpcClient = {
      getListreceivedAddress: vi.fn().mockResolvedValue([
        { address: SAMPLE_ADDR_1, label: 'Has Tokens', amount: 0 },
        { address: SAMPLE_ADDR_2, label: 'Empty', amount: 0 },
      ]),
      listMineAccountsBySymbol: vi.fn().mockResolvedValue([
        { owner: SAMPLE_ADDR_1, amount: '10.00000000@DUSD' },
      ]),
      getNewAddress: vi.fn(),
      setLabel: vi.fn(),
    };

    // Default excludes hidden empty addresses, but keeps addresses holding token balances
    const visibleOnly = await loadOwnWalletAddresses(rpcClient, {
      network: 'regtest',
    });
    expect(visibleOnly.addresses.map((a) => a.address)).toEqual([SAMPLE_ADDR_1]);
    expect(visibleOnly.addresses[0].isHidden).toBe(false);

    // includeHidden returns both with isHidden flag on empty archived address
    const withHidden = await loadOwnWalletAddresses(rpcClient, {
      includeHidden: true,
      network: 'regtest',
    });
    expect(withHidden.addresses).toHaveLength(2);
    expect(
      withHidden.addresses.find((a) => a.address === SAMPLE_ADDR_2)?.isHidden
    ).toBe(true);

    // Restore brings it back
    unhideWalletAddress(SAMPLE_ADDR_2, 'regtest');
    const afterRestore = await loadOwnWalletAddresses(rpcClient, {
      network: 'regtest',
    });
    expect(afterRestore.addresses.map((a) => a.address)).toContain(
      SAMPLE_ADDR_2
    );
  });
});
