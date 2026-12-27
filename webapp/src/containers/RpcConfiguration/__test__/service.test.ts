// TODO: fix the test RPC configuration service
import { isBlockchainStarted } from '../service';
import * as testData from './testData.json';
import { mockAxios } from '../../../utils/testUtils/mockUtils';
import { DIFF } from '../../../constants';

describe('Name of the group', () => {
  beforeAll(() => {
    vi.useFakeTimers();
  });
  beforeEach(() => {
    vi.spyOn(globalThis, 'setInterval');
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.clearAllMocks();
  });
  it('should check for isBlockChainFunc', async () => {
    const post = vi
      .fn()
      .mockResolvedValue({ data: testData.isBlockchainStarted });
    const emmitter = vi.fn();
    mockAxios(post);
    isBlockchainStarted(emmitter, {});
    vi.advanceTimersByTime(DIFF);
    expect(post).toHaveBeenCalledTimes(1);
    expect(setInterval).toHaveBeenCalledTimes(1);
    expect(setInterval).toHaveBeenLastCalledWith(expect.any(Function), DIFF);
  });

  it('should check for isBlockChainFunc', async () => {
    const count = 50;
    const post = vi.fn().mockRejectedValue('Error');
    const emmitter = vi.fn();
    mockAxios(post);
    isBlockchainStarted(emmitter, {});
    vi.advanceTimersByTime(DIFF * count);
    expect(post).toHaveBeenCalledTimes(count);
    expect(setInterval).toHaveBeenCalledTimes(1);
    expect(setInterval).toHaveBeenLastCalledWith(expect.any(Function), DIFF);
  });
});
