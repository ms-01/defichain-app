const path = require('path');
const fs = require('fs/promises');
const { execFile } = require('child_process');
const { promisify } = require('util');
const nodePackageJson = require('../package.json');
const Downloader = require('nodejs-file-downloader');

const execFileAsync = promisify(execFile);

async function extractBinary(archivePath, binDir, binFileName) {
  if (archivePath.endsWith('.tar.gz') || archivePath.endsWith('.tgz')) {
    await execFileAsync('tar', [
      '-xzf',
      archivePath,
      '-C',
      binDir,
      '--strip-components=2',
      '--wildcards',
      `*/${binFileName}`,
    ]);
  } else if (archivePath.endsWith('.zip')) {
    const tmpExtract = await fs.mkdtemp(path.join(binDir, '.extract-'));
    try {
      await execFileAsync('unzip', ['-o', '-j', archivePath, `*/${binFileName}`, '-d', tmpExtract]);
      await fs.rename(path.join(tmpExtract, binFileName), path.join(binDir, binFileName));
    } finally {
      await fs.rm(tmpExtract, { recursive: true, force: true });
    }
  } else {
    throw new Error(`Unsupported archive format: ${archivePath}`);
  }
}

async function main() {
  // parent dir - dirname cuts out the leaf
  const rootDir = path.dirname(__dirname);
  const distDir = path.join(rootDir, 'dist');
  const tempDir = path.join(distDir, 'temp');
  const platforms = ['linux', 'mac', 'win'];

  const binDirs = new Map();
  platforms.forEach((platform) =>
    binDirs.set(platform, path.join('bin', platform))
  );

  const platform = processPlatformArg(process.argv[2]);

  console.log('root dir: ' + rootDir);
  await Promise.all(
    [tempDir, ...binDirs.values()].map((x) => fs.mkdir(x, { recursive: true }))
  );

  const pkgConf = nodePackageJson.config;
  const ainVersion = pkgConf.ainVersion;
  if (ainVersion.length === 0) throw new Error('invalid version');

  // Note: TODO (Add support for dev-builds and hotfixes directly with url)
  // artifactWin, artifactLinux and artifactMac expected on pkgConf.
  const artifacts = new Map();
  platforms.forEach((x) =>
    artifacts.set(x, pkgConf['artifact' + x[0].toUpperCase() + x.substring(1)])
  );

  console.log('artifacts: ', artifacts);

  const platformRunners = new Map();
  platforms.forEach((platform) =>
    platformRunners.set(platform, () =>
      downloadExtractAndCopy(
        platform,
        ainVersion,
        artifacts.get(platform),
        binDirs.get(platform),
        tempDir
      )
    )
  );

  if (platform) {
    await platformRunners.get(platform)();
    return;
  }

  await Promise.all([...platformRunners.values()].map((x) => x()));
}

async function downloadExtractAndCopy(
  platform,
  version,
  artifact,
  binDir,
  tempDir
) {
  const binFileName = 'defid' + (platform == 'win' ? '.exe' : '');
  const cliFileName = 'defi-cli' + (platform == 'win' ? '.exe' : '');
  const binFilePath = `${binDir}/${binFileName}`;

  const localBinDir = process.env.PREBUILD_LOCAL_BIN_DIR;
  if (localBinDir) {
    const srcDefid = path.join(localBinDir, binFileName);
    const srcCli = path.join(localBinDir, cliFileName);
    console.log(`> local mode: copying from ${localBinDir} => ${binDir}`);
    await fs.rm(binFilePath, { force: true });
    await fs.copyFile(srcDefid, binFilePath);
    if (platform !== 'win') await fs.chmod(binFilePath, 0755);
    try {
      const cliDst = path.join(binDir, cliFileName);
      await fs.rm(cliDst, { force: true });
      await fs.copyFile(srcCli, cliDst);
      if (platform !== 'win') await fs.chmod(cliDst, 0755);
    } catch {
      // defi-cli is optional for packaging
    }
    return;
  }

  const packageUrl = getUrl(platform, version, artifact);
  const fileName = path.basename(packageUrl);
  const filePath = `${tempDir}/${fileName}`;

  console.log(`plaform: ${platform}`);
  console.log(`package url: ${packageUrl}`);
  console.log(`bin dir: ${binDir}`);
  console.log(`temp dir: ${tempDir}`);

  console.log(`> delete: ${filePath}`);
  await fs.rm(filePath, { force: true });
  console.log(`> delete: ${binFilePath}`);
  await fs.rm(binFilePath, { force: true });

  const downloader = new Downloader({
    url: packageUrl,
    directory: tempDir,
    cloneFiles: false,
    maxAttempts: 3,
    onProgress: function (percentage, chunk, remainingSize) {
      //Gets called with each chunk.
      process.stdout.write(`${percentage} % / ${remainingSize} \r`);
    },
  });

  console.log(`> download: ${packageUrl}`);
  await downloader.download();
  process.stdout.write(`\r100 % ${' '.repeat(40)}\n`);

  console.log(`> extract ${filePath} => ${binFilePath}`);
  await extractBinary(filePath, binDir, binFileName);

  console.log(`> set chmod 0777 => ${binFilePath}`);
  await fs.chmod(binFilePath, 0777);
}

function getUrl(platform, version, artifact) {
  if (artifact) return artifact;
  const releaseRepo =
    process.env.AIN_RELEASE_REPO ||
    (nodePackageJson.config && nodePackageJson.config.ainReleaseRepo) ||
    'DeFiCh/ain';
  const baseOverride = process.env.AIN_RELEASE_BASE_URL;
  const githubReleaseUrlBase = baseOverride
    ? baseOverride.replace(/\/+$/, '')
    : `https://github.com/${releaseRepo}/releases/download/v${version}`;
  const platformSuffix = getPlatformUrlSuffix(platform);
  const fileName = `defichain-${version}-${platformSuffix}`;
  return `${githubReleaseUrlBase}/${fileName}`;
}

function getPlatformUrlSuffix(platform) {
  switch (platform) {
    case 'linux':
      return 'x86_64-pc-linux-gnu.tar.gz';
    case 'mac':
      return 'x86_64-apple-darwin.tar.gz';
    case 'win':
      return 'x86_64-w64-mingw32.zip';
    default:
      throw new Error('invalid platform');
  }
}

function processPlatformArg(arg) {
  if (!arg) return '';
  switch (arg) {
    case 'linux':
      return 'linux';
    case 'win':
    case 'win32':
      return 'win';
    case 'mac':
    case 'darwin':
      return 'mac';
    default:
      throw new Error('invalid platform arg');
  }
}

main()
  .then(() => {
    console.log('> done');
  })
  .catch((err) => console.error(err));
