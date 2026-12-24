import {
  calculatePoolShareMetrics,
  calculatePriceRatios,
  formatCommissionRate,
  formatMetricValue,
  getTokenStatusTags,
  parseTokenBalance,
  splitPoolSymbol,
} from '../detailMetrics';

describe('detailMetrics', () => {
  describe('splitPoolSymbol', () => {
    it('splits standard pool symbols', () => {
      expect(splitPoolSymbol('BTC-DFI')).toEqual({
        tokenA: 'BTC',
        tokenB: 'DFI',
      });
    });

    it('handles missing or empty symbols safely', () => {
      expect(splitPoolSymbol(undefined)).toEqual({ tokenA: '', tokenB: '' });
      expect(splitPoolSymbol('')).toEqual({ tokenA: '', tokenB: '' });
      expect(splitPoolSymbol('   ')).toEqual({ tokenA: '', tokenB: '' });
    });

    it('handles symbols with extra dashes', () => {
      expect(splitPoolSymbol('dTSLA-DFI-v1')).toEqual({
        tokenA: 'dTSLA',
        tokenB: 'DFI-v1',
      });
    });
  });

  describe('parseTokenBalance', () => {
    it('sums matching entries by symbolKey or tokenId', () => {
      const balances = [
        '1.50000000@BTC',
        '0.25000000@1',
        '100.00000000@DFI',
      ];
      expect(parseTokenBalance(balances, 'BTC', '1').toFixed(8)).toBe(
        '1.75000000'
      );
      expect(parseTokenBalance(balances, 'DFI', '0').toFixed(8)).toBe(
        '100.00000000'
      );
    });

    it('returns zero for missing, empty, or malformed input', () => {
      expect(parseTokenBalance([], 'BTC', '1').toFixed(8)).toBe('0.00000000');
      expect(parseTokenBalance(null, 'BTC', '1').toFixed(8)).toBe('0.00000000');
      expect(parseTokenBalance(['invalid', '@BTC', 'NaN@BTC'], 'BTC').toFixed(8)).toBe(
        '0.00000000'
      );
      expect(parseTokenBalance(['5.0@BTC'], '', '').toFixed(8)).toBe(
        '0.00000000'
      );
    });
  });

  describe('calculatePriceRatios', () => {
    it('computes A/B and B/A ratios to 8 decimals', () => {
      expect(calculatePriceRatios(10, 500000)).toEqual({
        aPerB: '0.00002000',
        bPerA: '50000.00000000',
      });
    });

    it('returns null when reserves are zero, negative, missing, or invalid', () => {
      expect(calculatePriceRatios(0, 100)).toBeNull();
      expect(calculatePriceRatios(100, 0)).toBeNull();
      expect(calculatePriceRatios(-1, 100)).toBeNull();
      expect(calculatePriceRatios(undefined, 100)).toBeNull();
      expect(calculatePriceRatios('abc', 100)).toBeNull();
    });
  });

  describe('calculatePoolShareMetrics', () => {
    it('computes share percentage and estimated underlying reserves', () => {
      expect(calculatePoolShareMetrics(25, 100, 10, 5000)).toEqual({
        sharePercentage: '25.00000000',
        pooledA: '2.50000000',
        pooledB: '1250.00000000',
      });
    });

    it('returns zeros when LP amount or total liquidity is zero or missing', () => {
      const zeroResult = {
        sharePercentage: '0.00000000',
        pooledA: '0.00000000',
        pooledB: '0.00000000',
      };
      expect(calculatePoolShareMetrics(0, 100, 10, 5000)).toEqual(zeroResult);
      expect(calculatePoolShareMetrics(10, 0, 10, 5000)).toEqual(zeroResult);
      expect(calculatePoolShareMetrics(undefined, undefined, 10, 5000)).toEqual(
        zeroResult
      );
      expect(calculatePoolShareMetrics('NaN', 100, 10, 5000)).toEqual(
        zeroResult
      );
    });
  });

  describe('formatCommissionRate', () => {
    it('formats decimal commission rates as percentages', () => {
      expect(formatCommissionRate(0.002)).toBe('0.20%');
      expect(formatCommissionRate(0)).toBe('0.00%');
      expect(formatCommissionRate(0.0015, 3)).toBe('0.150%');
    });

    it('returns "-" for missing, negative, or invalid values', () => {
      expect(formatCommissionRate(undefined)).toBe('-');
      expect(formatCommissionRate(-0.01)).toBe('-');
      expect(formatCommissionRate('bad')).toBe('-');
    });
  });

  describe('formatMetricValue', () => {
    it('formats finite numeric values and falls back on invalid inputs', () => {
      expect(formatMetricValue(123.456789, 4)).toBe('123.4568');
      expect(formatMetricValue('0', 8)).toBe('0.00000000');
      expect(formatMetricValue(undefined)).toBe('-');
      expect(formatMetricValue('')).toBe('-');
      expect(formatMetricValue(NaN, 8, '0')).toBe('0');
    });
  });

  describe('getTokenStatusTags', () => {
    it('prioritizes LPS, then DAT, then DCT', () => {
      expect(getTokenStatusTags({ isLPS: true, isDAT: true })).toEqual({
        isDAT: true,
        isLPS: true,
        labelKey: 'lps',
      });
      expect(getTokenStatusTags({ isLPS: false, isDAT: true })).toEqual({
        isDAT: true,
        isLPS: false,
        labelKey: 'dat',
      });
      expect(getTokenStatusTags({ isLPS: false, isDAT: false })).toEqual({
        isDAT: false,
        isLPS: false,
        labelKey: 'dct',
      });
    });
  });
});
