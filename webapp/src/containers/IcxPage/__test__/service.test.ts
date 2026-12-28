import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  ICX_GOV_ATTRIBUTE_KEY,
  computeEstimatedCounterAmount,
  computePairSummaries,
  handleCloseIcxOrder,
  handleCreateIcxOrder,
  handleFetchIcxData,
  handleFetchIcxHtlcsByOffer,
  handleMakeIcxOffer,
  normalizeIcxHtlcs,
  normalizeIcxOrders,
  parseIcxEnabledFromAttributes,
} from '../service';

const mockRpc = {
  getGovAttribute: vi.fn(),
  icxListOrders: vi.fn(),
  icxListHtlcs: vi.fn(),
  getLatestSyncedBlock: vi.fn(),
  getTokenBalancesBySymbol: vi.fn(),
  spvSyncStatus: vi.fn(),
  spvGetBalance: vi.fn(),
  icxCreateOrder: vi.fn(),
  icxMakeOffer: vi.fn(),
  icxCloseOrder: vi.fn(),
};

describe('IcxPage service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('parseIcxEnabledFromAttributes', () => {
    it('returns true when attribute is "true" or boolean true', () => {
      expect(
        parseIcxEnabledFromAttributes({
          ATTRIBUTES: { [ICX_GOV_ATTRIBUTE_KEY]: 'true' },
        })
      ).toBe(true);
      expect(
        parseIcxEnabledFromAttributes({
          ATTRIBUTES: { [ICX_GOV_ATTRIBUTE_KEY]: true },
        })
      ).toBe(true);
      expect(
        parseIcxEnabledFromAttributes({
          ATTRIBUTES: { [ICX_GOV_ATTRIBUTE_KEY]: ' TRUE ' },
        })
      ).toBe(true);
    });

    it('returns false when attribute is "false", missing, or input is empty', () => {
      expect(
        parseIcxEnabledFromAttributes({
          ATTRIBUTES: { [ICX_GOV_ATTRIBUTE_KEY]: 'false' },
        })
      ).toBe(false);
      expect(parseIcxEnabledFromAttributes({ ATTRIBUTES: {} })).toBe(false);
      expect(parseIcxEnabledFromAttributes(null)).toBe(false);
      expect(parseIcxEnabledFromAttributes(undefined)).toBe(false);
    });
  });

  describe('normalizeIcxOrders', () => {
    it('normalizes INTERNAL and EXTERNAL orders and ignores WARNING key', () => {
      const result = normalizeIcxOrders({
        WARNING: 'deprecated warning',
        tx1: {
          status: 'OPEN',
          type: 'INTERNAL',
          tokenFrom: 'DFI',
          chainTo: 'BTC',
          ownerAddress: 'df1qabc',
          amountFrom: '10.00000000',
          amountToFill: '5.00000000',
          orderPrice: '0.00010000',
          amountToFillInToAsset: '0.00050000',
          height: 100,
          expireHeight: 200,
        },
        tx2: {
          status: 'FILLED',
          type: 'EXTERNAL',
          chainFrom: 'BTC',
          tokenTo: 'BTC#1',
          ownerAddress: 'df1qdef',
          amountFrom: '0.50000000',
          amountToFill: '0',
          orderPrice: '10000.00000000',
          amountToFillInToAsset: '0',
          height: 150,
          expireHeight: 250,
          expired: true,
        },
      });

      expect(result).toHaveLength(2);
      expect(result[0].txId).toBe('tx2');
      expect(result[0].pairKey).toBe('BTC#1/BTC');
      expect(result[0].pairLabel).toBe('BTC -> BTC#1');
      expect(result[0].expired).toBe(true);
      expect(result[1].txId).toBe('tx1');
      expect(result[1].pairKey).toBe('DFI/BTC');
      expect(result[1].pairLabel).toBe('DFI -> BTC');
    });

    it('returns empty array for invalid inputs', () => {
      expect(normalizeIcxOrders(null)).toEqual([]);
      expect(normalizeIcxOrders(undefined)).toEqual([]);
    });
  });

  describe('computePairSummaries', () => {
    it('computes bestBid, bestAsk, lastFilledPrice and sorts DFI/BTC first', () => {
      const orders = normalizeIcxOrders({
        o1: {
          status: 'OPEN',
          type: 'INTERNAL',
          tokenFrom: 'DFI',
          chainTo: 'BTC',
          orderPrice: '0.00005',
          height: 10,
        },
        o2: {
          status: 'OPEN',
          type: 'EXTERNAL',
          chainFrom: 'BTC',
          tokenTo: 'DFI',
          orderPrice: '0.00004',
          height: 11,
        },
        o3: {
          status: 'FILLED',
          type: 'INTERNAL',
          tokenFrom: 'DFI',
          chainTo: 'BTC',
          orderPrice: '0.000045',
          height: 12,
        },
        o4: {
          status: 'OPEN',
          type: 'INTERNAL',
          tokenFrom: 'DUSD',
          chainTo: 'BTC',
          orderPrice: '0.00001',
          height: 13,
        },
      });

      const summaries = computePairSummaries(orders);
      expect(summaries).toHaveLength(2);
      expect(summaries[0].pairKey).toBe('DFI/BTC');
      expect(summaries[0].bestAsk).toBe('0.00005');
      expect(summaries[0].bestBid).toBe('0.00004');
      expect(summaries[0].lastFilledPrice).toBe('0.000045');
      expect(summaries[1].pairKey).toBe('DUSD/BTC');
    });
  });

  describe('computeEstimatedCounterAmount', () => {
    it('returns formatted counter amount or null for invalid inputs', () => {
      expect(computeEstimatedCounterAmount('1000', '0.00005')).toBe('0.05');
      expect(computeEstimatedCounterAmount('0', '0.00005')).toBeNull();
      expect(computeEstimatedCounterAmount('100', '-1')).toBeNull();
    });
  });

  describe('normalizeIcxHtlcs', () => {
    it('normalizes DFC and EXTERNAL HTLCs sorted by height descending', () => {
      const result = normalizeIcxHtlcs({
        WARNING: 'note',
        htlc1: {
          type: 'DFC',
          status: 'OPEN',
          offerTx: 'offer1',
          amount: '1.00000000',
          amountInEXTAsset: '0.00010000',
          hash: 'hash1',
          timeout: 50,
          height: 10,
          refundHeight: 60,
        },
        htlc2: {
          type: 'EXTERNAL',
          status: 'CLOSED',
          offerTx: 'offer2',
          amount: '0.00020000',
          amountInDFCAsset: '2.00000000',
          hash: 'hash2',
          timeout: 40,
          height: 20,
        },
      });

      expect(result).toHaveLength(2);
      expect(result[0].txId).toBe('htlc2');
      expect(result[0].counterAmount).toBe('2.00000000');
      expect(result[1].txId).toBe('htlc1');
      expect(result[1].counterAmount).toBe('0.00010000');
    });
  });

  describe('handleFetchIcxData', () => {
    it('returns disabled governance state and SPV status', async () => {
      mockRpc.getGovAttribute.mockResolvedValue({ ATTRIBUTES: {} });
      mockRpc.icxListOrders.mockResolvedValue({});
      mockRpc.icxListHtlcs.mockResolvedValue({});
      mockRpc.getLatestSyncedBlock.mockResolvedValue(12345);
      mockRpc.getTokenBalancesBySymbol.mockResolvedValue(['10.0@DFI', '1.0@DUSD']);
      mockRpc.spvSyncStatus.mockResolvedValue({
        connected: true,
        current: 100,
        estimated: 100,
      });
      mockRpc.spvGetBalance.mockResolvedValue(0.25);

      const data = await handleFetchIcxData(mockRpc);
      expect(data.icxEnabled).toBe(false);
      expect(data.statusSource).toBe('governance');
      expect(data.currentBlockHeight).toBe(12345);
      expect(data.availableTokens).toContain('DFI');
      expect(data.availableTokens).toContain('DUSD');
      expect(data.spv.connected).toBe(true);
      expect(data.spv.balance).toBe(0.25);
    });

    it('falls back to unavailable and disabled when RPCs fail', async () => {
      mockRpc.getGovAttribute.mockRejectedValue(new Error('gov rpc failed'));
      mockRpc.icxListOrders.mockRejectedValue(new Error('orders rpc failed'));
      mockRpc.icxListHtlcs.mockRejectedValue(new Error('htlcs rpc failed'));
      mockRpc.spvSyncStatus.mockRejectedValue(new Error('spv disabled'));

      const data = await handleFetchIcxData(mockRpc);
      expect(data.icxEnabled).toBe(false);
      expect(data.statusSource).toBe('unavailable');
      expect(data.statusError).toContain('gov rpc failed');
      expect(data.ordersError).toContain('orders rpc failed');
      expect(mockRpc.icxListHtlcs).not.toHaveBeenCalled();
      expect(data.htlcsError).toBe('');
      expect(data.spv.available).toBe(false);
      expect(data.spv.error).toContain('spv disabled');
    });

    it('fetches HTLCs only when an offerTx is supplied', async () => {
      mockRpc.icxListHtlcs.mockResolvedValue({});
      expect(await handleFetchIcxHtlcsByOffer('   ', mockRpc)).toEqual([]);
      expect(mockRpc.icxListHtlcs).not.toHaveBeenCalled();

      await handleFetchIcxHtlcsByOffer('offer-tx-123', mockRpc);
      expect(mockRpc.icxListHtlcs).toHaveBeenCalledWith({
        offerTx: 'offer-tx-123',
        limit: 50,
      });
    });
  });

  describe('write handlers', () => {
    it('submits INTERNAL and EXTERNAL orders correctly', async () => {
      mockRpc.icxCreateOrder.mockResolvedValue('tx-created');
      const tx = await handleCreateIcxOrder(
        {
          direction: 'INTERNAL',
          tokenSymbol: 'DFI',
          ownerAddress: 'df1qowner',
          receivePubkey: '02abc',
          amountFrom: '100',
          orderPrice: '0.00005',
          expiry: 500,
        },
        mockRpc
      );
      expect(tx).toBe('tx-created');
      expect(mockRpc.icxCreateOrder).toHaveBeenCalledWith({
        tokenFrom: 'DFI',
        chainTo: 'BTC',
        ownerAddress: 'df1qowner',
        receivePubkey: '02abc',
        amountFrom: 100,
        orderPrice: 0.00005,
        expiry: 500,
      });
    });

    it('submits makeOffer and closeOrder', async () => {
      mockRpc.icxMakeOffer.mockResolvedValue('tx-offer');
      mockRpc.icxCloseOrder.mockResolvedValue('tx-close');

      expect(
        await handleMakeIcxOffer(
          {
            orderTx: 'order-1',
            amount: '25',
            ownerAddress: 'df1qtaker',
          },
          mockRpc
        )
      ).toBe('tx-offer');
      expect(await handleCloseIcxOrder('order-1', mockRpc)).toBe('tx-close');
    });
  });
});
