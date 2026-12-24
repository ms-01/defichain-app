import semverParse from 'semver/functions/parse';
import semverGte from 'semver/functions/gte';
import type SemVer from 'semver/classes/semver';

/**
 * Extract and parse a semantic version (X.Y.Z with optional -prerelease)
 * from a DeFiChain subversion string such as "/DeFiChain:4.2.7/",
 * "/DeFiChain:4.2.7-beta9/", "/DeFiChain:4.2.7(comment)/", or "4.2.7.0".
 * Returns null when no valid semver version can be extracted (fail closed).
 */
export function parseNodeVersion(subversionOrVersion: string): SemVer | null {
  if (typeof subversionOrVersion !== 'string') {
    return null;
  }
  const match = subversionOrVersion.match(
    /(\d+)\.(\d+)\.(\d+)(?:\.\d+)?(-[0-9A-Za-z.-]+)?/
  );
  if (!match) {
    return null;
  }
  const rawPrerelease = match[4] ?? '';
  // Normalize compact prerelease tags like "-beta9" / "-beta10" / "-rc1" to
  // dot-separated numeric identifiers ("-beta.9" / "-beta.10" / "-rc.1") so
  // semver compares the trailing number numerically instead of lexicographically.
  const prerelease = rawPrerelease.replace(/([A-Za-z]+)(\d+)/g, '$1.$2');
  const normalized = `${match[1]}.${match[2]}.${match[3]}${prerelease}`;
  return semverParse(normalized);
}

/**
 * Check whether a running node's subversion satisfies the required target version.
 * Requires the same major version and >= targetVersion under semver ordering
 * (including patch and prerelease precedence). Fails closed on invalid inputs.
 */
export function isCompatibleNodeVersion(
  subversionOrVersion: string,
  targetVersion: string
): boolean {
  const found = parseNodeVersion(subversionOrVersion);
  const target = parseNodeVersion(targetVersion);
  if (!found || !target) {
    return false;
  }
  return found.major === target.major && semverGte(found, target);
}
