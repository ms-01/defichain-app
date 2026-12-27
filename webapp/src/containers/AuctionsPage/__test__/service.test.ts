import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUCTIONS_PAGE_SIZE,
  calculateMinNextBid,
  filterAuctions,
  formatRemainingBlocks,
  handleFetchAuctionsData,
  handlePlaceAuctionBid,
  parseAuctionHistoryItem,
  parseAuctionItem,
} from '../service';

const mockRpc = {
  getLatestSyncedBlock: vi.fn(),
  getListreceivedAddress: vi.fn(),
  getTokenBalancesBySymbol: vi.fn(),
  listAuctions: vi.fn(),
  listAuctionHistory: vi.fn(),
  placeAuctionBid: vi.fn(),
};

describe('AuctionsPage service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('computes consensus-exact minimum next bids for first and override bids', () => {
    // First bid: 100 * 1.05 = 105.00000000
    expect(calculateMinNextBid('100.00000000', 5)).toBe('105.00000000');

    // First bid with rounding up to satoshi
    expect(calculateMinNextBid('0.00000001', 5)).toBe('0.00000002');

    // Override bid: 105 * 1.01 = 106.05000000
    expect(calculateMinNextBid('100.00000000', 5, '105.00000000')).toBe(
      '106.05000000'
    );

    // Dust override strictly greater than previous highest bid
    expect(calculateMinNextBid('0.00000001', 5, '0.00000001')).toBe(
      '0.00000002'
    );
  });

  it('parses auctions, batches, history items, and remaining blocks', () => {
    const owned = new Set(['dBidder']);
    const auction = parseAuctionItem(
      {
        vaultId: 'a'.repeat(64),
        loanSchemeId: 'MIN150',
        ownerAddress: 'dOwner',
        state: 'inLiquidation',
        liquidationHeight: 2000,
        batchCount: 1,
        liquidationPenalty: 5,
        batches: [
          {
            index: 0,
            collaterals: ['100.00000000@DFI'],
            loan: '200.00000000@DUSD',
            highestBid: {
              owner: 'dBidder',
              amount: '210.00000000@DUSD',
            },
          },
        ],
      },
      owned
    );

    expect(auction.batches).toHaveLength(1);
    expect(auction.batches[0].highestBid?.isMine).toBe(true);
    expect(auction.batches[0].minNextBid).toBe('212.10000000');
    expect(auction.batches[0].minNextBidSymbol).toBe('DUSD');

    const hist = parseAuctionHistoryItem({
      winner: 'dBidder',
      blockHeight: 1999,
      vaultId: 'b'.repeat(64),
      batchIndex: 0,
      auctionBid: '215.00000000@DUSD',
      auctionWon: ['100.00000000@DFI'],
    });
    expect(hist.auctionBid.symbol).toBe('DUSD');
    expect(hist.auctionWon[0].symbol).toBe('DFI');

    expect(formatRemainingBlocks(2120, 2000)).toEqual({
      blocksLeft: 120,
      approxLabel: '~1h',
    });
    expect(formatRemainingBlocks(2030, 2000)).toEqual({
      blocksLeft: 30,
      approxLabel: '~15m',
    });
  });

  it('filters auctions by loan token and search query, sorted by liquidationHeight', () => {
    const a1 = parseAuctionItem({
      vaultId: 'vLate',
      liquidationHeight: 3000,
      batches: [{ index: 0, collaterals: ['10@DFI'], loan: '100@DUSD' }],
    });
    const a2 = parseAuctionItem({
      vaultId: 'vSoon',
      liquidationHeight: 2100,
      batches: [{ index: 0, collaterals: ['1@BTC'], loan: '5@TSLA' }],
    });

    expect(filterAuctions([a1, a2], 'ALL', '').map((a) => a.vaultId)).toEqual([
      'vSoon',
      'vLate',
    ]);
    expect(filterAuctions([a1, a2], 'TSLA', '').map((a) => a.vaultId)).toEqual([
      'vSoon',
    ]);
    expect(filterAuctions([a1, a2], 'ALL', 'btc').map((a) => a.vaultId)).toEqual([
      'vSoon',
    ]);
  });

  it('fetches auctions and degrades gracefully when -acindex is disabled', async () => {
    mockRpc.getLatestSyncedBlock.mockResolvedValue(1500);
    mockRpc.getListreceivedAddress.mockResolvedValue([{ address: 'dMine' }]);
    mockRpc.getTokenBalancesBySymbol.mockResolvedValue(['500.00000000@DUSD']);
    mockRpc.listAuctions.mockResolvedValue([
      {
        vaultId: 'v1',
        liquidationHeight: 1600,
        liquidationPenalty: 5,
        batches: [{ index: 0, collaterals: ['50@DFI'], loan: '100@DUSD' }],
      },
    ]);
    mockRpc.listAuctionHistory.mockRejectedValue(
      new Error('-acindex is needed for auction history')
    );

    const data = await handleFetchAuctionsData(mockRpc as any);
    expect(data.auctions).toHaveLength(1);
    expect(data.currentBlockHeight).toBe(1500);
    expect(data.tokenBalances.DUSD).toBe('500.00000000');
    expect(data.history).toEqual([]);
    expect(data.historyUnavailableReason).toContain('acindex');
  });

  it('submits placeAuctionBid with auto account selection', async () => {
    mockRpc.placeAuctionBid.mockResolvedValue('txBid1');
    const txid = await handlePlaceAuctionBid(
      {
        vaultId: 'v1',
        batchIndex: 0,
        amount: '105.00000000',
        symbol: 'DUSD',
      },
      mockRpc as any
    );
    expect(txid).toBe('txBid1');
    expect(mockRpc.placeAuctionBid).toHaveBeenCalledWith(
      'v1',
      0,
      '*',
      '105@DUSD'
    );
  });

  it('paginates multi-page auctions and parses owned history & highest bids', async () => {
    mockRpc.getLatestSyncedBlock.mockResolvedValue(2000);
    mockRpc.getListreceivedAddress.mockResolvedValue([{ address: 'dMyAddr' }]);
    mockRpc.getTokenBalancesBySymbol.mockResolvedValue(['1000.00000000@DUSD']);

    const page1 = Array.from({ length: AUCTIONS_PAGE_SIZE }, (_, idx) => ({
      vaultId: `a${String(idx).padStart(3, '0')}`,
      ownerAddress: idx === 0 ? 'dMyAddr' : 'dOther',
      liquidationHeight: 2050 + idx,
      liquidationPenalty: 5,
      batches: [
        {
          index: 0,
          collaterals: ['10@DFI'],
          loan: '50@DUSD',
          highestBid:
            idx === 0
              ? { owner: 'dMyAddr', amount: '55@DUSD' }
              : undefined,
        },
      ],
    }));
    const page2 = [
      {
        vaultId: 'aLast',
        ownerAddress: 'dOther',
        liquidationHeight: 2500,
        liquidationPenalty: 5,
        batches: [{ index: 0, collaterals: ['20@DFI'], loan: '100@DUSD' }],
      },
    ];
    mockRpc.listAuctions
      .mockResolvedValueOnce(page1)
      .mockResolvedValueOnce(page2);
    mockRpc.listAuctionHistory.mockResolvedValue([
      {
        winner: 'dMyAddr',
        blockHeight: 1990,
        vaultId: 'vWon',
        batchIndex: 1,
        auctionBid: '220.00000000@DUSD',
        auctionWon: ['120.00000000@DFI'],
      },
    ]);

    const data = await handleFetchAuctionsData(mockRpc as any);

    expect(mockRpc.listAuctions).toHaveBeenCalledTimes(2);
    expect(mockRpc.listAuctions).toHaveBeenNthCalledWith(2, {
      start: {
        vaultId: `a${String(AUCTIONS_PAGE_SIZE - 1).padStart(3, '0')}`,
        height: 2050 + AUCTIONS_PAGE_SIZE - 1,
      },
      including_start: false,
      limit: AUCTIONS_PAGE_SIZE,
    });
    expect(data.auctions).toHaveLength(AUCTIONS_PAGE_SIZE + 1);
    expect(data.auctions[0].isOwnVault).toBe(true);
    expect(data.auctions[0].batches[0].highestBid?.isMine).toBe(true);
    expect(data.history).toHaveLength(1);
    expect(data.history[0].vaultId).toBe('vWon');
    expect(data.historyUnavailableReason).toBe('');
  });

  it('rejects invalid bid amount or missing loan token symbol', async () => {
    await expect(
      handlePlaceAuctionBid(
        { vaultId: 'v1', batchIndex: 0, amount: '0', symbol: 'DUSD' },
        mockRpc as any
      )
    ).rejects.toThrow(/greater than 0/i);

    await expect(
      handlePlaceAuctionBid(
        { vaultId: 'v1', batchIndex: 0, amount: '100', symbol: '' },
        mockRpc as any
      )
    ).rejects.toThrow(/Loan token symbol is required/i);
  });
});
