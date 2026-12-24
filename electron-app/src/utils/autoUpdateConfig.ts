import semverPrerelease from 'semver/functions/prerelease';

export interface AutoUpdateConfig {
  allowPrerelease: boolean;
  channel?: string;
}

/**
 * Derive electron-updater prerelease and channel settings from the running app version.
 *
 * - GA versions (e.g. "4.2.7") disable prereleases and leave channel unset.
 * - Prerelease versions (e.g. "4.2.7-beta9", "4.2.7-beta.9", "4.2.7-rc.1") enable prereleases.
 * - Beta prereleases whose first identifier starts with "beta" (e.g. "beta9", "beta")
 *   explicitly map to channel "beta" so electron-updater's GitHubProvider treats them
 *   as beta-channel builds rather than custom channels and allows upgrading to GA releases.
 * - Invalid/empty version strings fail closed (allowPrerelease: false).
 */
export function getAutoUpdateConfig(version: string): AutoUpdateConfig {
  if (typeof version !== 'string' || version.length === 0) {
    return { allowPrerelease: false };
  }
  const prerelease = semverPrerelease(version);
  if (!prerelease || prerelease.length === 0) {
    return { allowPrerelease: false };
  }
  const firstId = String(prerelease[0]);
  if (firstId.startsWith('beta')) {
    return { allowPrerelease: true, channel: 'beta' };
  }
  return { allowPrerelease: true };
}
