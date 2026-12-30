import semverPrerelease from 'semver/functions/prerelease';

export interface AutoUpdateConfig {
  allowPrerelease: boolean;
  allowDowngrade: boolean;
  channel?: string;
}

/**
 * Derive electron-updater prerelease, downgrade, and channel settings from the
 * running app version.
 *
 * - GA versions (e.g. "4.2.7") disable prereleases and leave channel unset.
 * - Prerelease versions (e.g. "4.2.7-beta.14", "4.2.7-rc.1") enable prereleases.
 * - Beta prereleases whose first identifier starts with "beta" explicitly map to
 *   channel "beta" so electron-updater's GitHubProvider treats them as beta-channel
 *   builds and allows upgrading to newer beta.N or GA releases.
 * - `allowDowngrade` is always false (must be applied AFTER setting `channel`
 *   because electron-updater's `channel` setter implicitly sets `allowDowngrade = true`).
 * - Invalid/empty version strings fail closed (allowPrerelease: false).
 */
export function getAutoUpdateConfig(version: string): AutoUpdateConfig {
  if (typeof version !== 'string' || version.length === 0) {
    return { allowPrerelease: false, allowDowngrade: false };
  }
  const prerelease = semverPrerelease(version);
  if (!prerelease || prerelease.length === 0) {
    return { allowPrerelease: false, allowDowngrade: false };
  }
  const firstId = String(prerelease[0]);
  if (firstId.startsWith('beta')) {
    return { allowPrerelease: true, allowDowngrade: false, channel: 'beta' };
  }
  return { allowPrerelease: true, allowDowngrade: false };
}
