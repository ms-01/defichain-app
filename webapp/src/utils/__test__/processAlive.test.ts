import { describe, it, expect, vi, afterEach } from 'vitest';
import { isProcessAlive } from '../../../../electron-app/src/utils/processAlive';

describe('isProcessAlive', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns true for the currently running process PID', () => {
    expect(isProcessAlive(process.pid)).toBe(true);
  });

  it('returns false for invalid or non-positive PIDs without calling process.kill', () => {
    const killSpy = vi.spyOn(process, 'kill');
    expect(isProcessAlive(0)).toBe(false);
    expect(isProcessAlive(-5)).toBe(false);
    expect(isProcessAlive(Number.NaN)).toBe(false);
    expect(isProcessAlive(12.5)).toBe(false);
    expect(killSpy).not.toHaveBeenCalled();
  });

  it('returns false when process.kill throws ESRCH', () => {
    const err: any = new Error('No such process');
    err.code = 'ESRCH';
    vi.spyOn(process, 'kill').mockImplementation(() => {
      throw err;
    });
    expect(isProcessAlive(999999)).toBe(false);
  });

  it('returns true when process.kill throws EPERM (process exists, owned by another user)', () => {
    const err: any = new Error('Operation not permitted');
    err.code = 'EPERM';
    vi.spyOn(process, 'kill').mockImplementation(() => {
      throw err;
    });
    expect(isProcessAlive(1)).toBe(true);
  });
});
