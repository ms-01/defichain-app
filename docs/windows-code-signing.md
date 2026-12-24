# Windows Code Signing

This document describes how Windows code signing is configured for DeFi Wallet releases, what credentials release managers need to provision, how to verify signatures locally, and which alternative signing providers are supported.

## Scope: What Is Signed

When signing credentials are provided, `electron-builder` automatically signs:

- The packaged desktop executable: `dist/win-unpacked/DeFi Wallet.exe`
- The NSIS installer: `dist/DeFi Wallet Setup <version>.exe` (uploaded to GitHub Releases as `DeFi-Wallet-Setup-<version>.exe`)
- The NSIS uninstaller embedded in the installer

The bundled node binary (`bin/win/defid.exe`, downloaded by `scripts/prebuild.js`) is **not** re-signed by the desktop app pipeline. Keeping node binary signing in the upstream `ain` release pipeline preserves reproducible attestation and checksum consistency between standalone node releases and the desktop app bundle.

## Current CI Configuration

- **`package.json` (`build.win.signtoolOptions`):**
  - `signingHashAlgorithms: ["sha256"]` (disables legacy SHA-1 dual-signing).
  - `rfc3161TimeStampServer: "http://timestamp.digicert.com"` (ensures signatures stay valid after certificate expiration).
  - `verifyUpdateCodeSignature` remains at the `electron-builder` default (`true`).
  - No certificate paths or passwords are hardcoded in `package.json`.
- **`.github/workflows/release-builds.yml` (`publish_windows_version`):**
  - Uses `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` (separate from macOS `CSC_LINK` / `CSC_KEY_PASSWORD` so `.pfx` and `.p12` credentials do not collide if macOS builds are re-enabled).
  - Conditionally exports `WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD` in PowerShell only when non-empty, preventing `electron-builder` from attempting to parse an empty secret string on unsigned builds.
  - Verifies both `dist/win-unpacked/DeFi Wallet.exe` and `dist/DeFi Wallet Setup *.exe` with `Get-AuthenticodeSignature`.
  - Fails the job if:
    - Either expected artifact is missing.
    - `WIN_CSC_LINK` is configured and any artifact signature status is not `Valid`.
    - `REQUIRE_WINDOWS_SIGNING` is set to `true` and `WIN_CSC_LINK` is absent.
  - Emits a `::warning::` annotation when `WIN_CSC_LINK` is absent and `REQUIRE_WINDOWS_SIGNING` is not `true`.
- **`.github/workflows/dev-builds.yml`:**
  - Intentionally remains unsigned for PR and development builds.

## Required GitHub Actions Secrets & Variables

Configure these in the repository settings under **Settings → Secrets and variables → Actions**:

| Name | Type | Required | Description |
| --- | --- | --- | --- |
| `WIN_CSC_LINK` | Secret | For signed releases | Base64-encoded `.pfx` code-signing certificate (or HTTPS URL/path accepted by `electron-builder`). |
| `WIN_CSC_KEY_PASSWORD` | Secret | If `.pfx` is password-protected | Password for the `.pfx` certificate. |
| `REQUIRE_WINDOWS_SIGNING` | Variable | Optional | Set to `true` once signing credentials are provisioned to prevent accidentally publishing unsigned releases. |

### Encoding a `.pfx` Certificate for `WIN_CSC_LINK`

Never commit certificate files or passwords to the repository.

PowerShell (Windows):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("path\to\certificate.pfx")) | Set-Clipboard
```

Bash (Linux/macOS):

```bash
base64 -w 0 path/to/certificate.pfx
```

Paste the resulting single-line string into the `WIN_CSC_LINK` GitHub Actions secret and store the certificate password in `WIN_CSC_KEY_PASSWORD`.

## Local Signature Verification

On Windows, verify both the app executable and the installer after building or downloading a release artifact:

```powershell
# PowerShell Authenticode check
Get-AuthenticodeSignature "dist\win-unpacked\DeFi Wallet.exe" | Format-List Status, StatusMessage, SignerCertificate
Get-AuthenticodeSignature "dist\DeFi Wallet Setup <version>.exe" | Format-List Status, StatusMessage, SignerCertificate
```

With `signtool.exe` (from the Windows SDK):

```powershell
signtool verify /pa /v "dist\win-unpacked\DeFi Wallet.exe"
signtool verify /pa /v "dist\DeFi Wallet Setup <version>.exe"
```

A properly signed artifact reports `Status : Valid` and shows the organization's publisher subject and a valid RFC 3161 timestamp.

## Auto-Updater (`electron-updater`) Continuity

Because `win.verifyUpdateCodeSignature` defaults to `true`, `electron-updater` validates that downloaded updates are signed by a publisher matching `publisherName` (which defaults to the certificate's Common Name).

When rotating or replacing the signing certificate:

- Keep the exact same certificate `CN` / subject when possible.
- If the subject name changes, list **both** the previous and new publisher names under `build.win.signtoolOptions.publisherName` (or `build.win.azureSignOptions.publisherName`) so existing users can verify the transition update without signature errors.

## Alternative Signing Providers (Post-2023 Key Rules)

Since June 2023, CA/Browser Forum requirements mandate that new OV/EV code-signing private keys be stored on FIPS 140-2 Level 2 hardware tokens or cloud HSMs rather than exportable `.pfx` files. If an exportable `.pfx` is not available, `electron-builder` `26.x` supports these alternatives:

### Azure Trusted Signing (Native Support)

`electron-builder` natively supports Azure Trusted Signing via `build.win.azureSignOptions` (cannot be combined with `signtoolOptions`):

```json
"win": {
  "target": "NSIS",
  "azureSignOptions": {
    "endpoint": "https://<region>.codesigning.azure.net/",
    "certificateProfileName": "<profile-name>",
    "codeSigningAccountName": "<account-name>",
    "publisherName": "<exact-subject-cn>"
  }
}
```

In CI, configure the Azure credential environment variables (`AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`) from GitHub Actions secrets instead of `WIN_CSC_*`.

### Cloud HSM / Third-Party Signing Services

Services such as SignPath.io, DigiCert KeyLocker, or SSL.com eSigner can be integrated either via a custom `build.win.signtoolOptions.sign` script or a vendor-provided GitHub Action in `release-builds.yml`.

## SmartScreen Reputation Note

Even after signing with a valid OV certificate or a newly created Azure Trusted Signing profile, Windows Defender SmartScreen may display an "Unknown publisher" or reputation warning until sufficient download reputation accumulates (or an EV / established Trusted Signing identity is used).

## Release Verification Checklist

Once signing credentials are provisioned:

1. Add `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` secrets (and set `REQUIRE_WINDOWS_SIGNING=true` repository variable).
2. Run a release build via `.github/workflows/release-builds.yml`.
3. Confirm the `Verify Windows code signatures` step passes with `Status=Valid` for both `DeFi Wallet.exe` and `DeFi Wallet Setup <version>.exe`.
4. Download the published `DeFi-Wallet-Setup-<version>.exe`, verify locally with `Get-AuthenticodeSignature` or `signtool verify /pa /v`, and confirm installation/launch displays the publisher name instead of "Unknown Publisher".
