import { describe, expect, it } from 'vitest';
import { shouldDisplayUpdateErrorModal } from '../update.ipcRenderer';

describe('shouldDisplayUpdateErrorModal', () => {
  it('suppresses error modal while node is still loading / rewinding', () => {
    expect(
      shouldDisplayUpdateErrorModal({
        isRunning: false,
        isAppClosing: false,
        isUpdateStarted: false,
        isUserInitiatedDownload: false,
      })
    ).toBe(false);
    expect(
      shouldDisplayUpdateErrorModal({
        isRunning: false,
        isAppClosing: false,
        isUpdateStarted: true,
        isUserInitiatedDownload: true,
      })
    ).toBe(false);
  });

  it('suppresses error modal while app is shutting down', () => {
    expect(
      shouldDisplayUpdateErrorModal({
        isRunning: true,
        isAppClosing: true,
        isUpdateStarted: true,
        isUserInitiatedDownload: true,
      })
    ).toBe(false);
  });

  it('suppresses error modal on background startup update check failures (e.g. offline)', () => {
    expect(
      shouldDisplayUpdateErrorModal({
        isRunning: true,
        isAppClosing: false,
        isUpdateStarted: false,
        isUserInitiatedDownload: false,
      })
    ).toBe(false);
  });

  it('displays error modal when node is running and user-initiated download fails', () => {
    expect(
      shouldDisplayUpdateErrorModal({
        isRunning: true,
        isAppClosing: false,
        isUpdateStarted: false,
        isUserInitiatedDownload: true,
      })
    ).toBe(true);
    expect(
      shouldDisplayUpdateErrorModal({
        isRunning: true,
        isAppClosing: false,
        isUpdateStarted: true,
        isUserInitiatedDownload: false,
      })
    ).toBe(true);
  });
});
