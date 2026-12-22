const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function findRcedit() {
  const cacheRoot = path.join(process.env.LOCALAPPDATA || '', 'electron-builder', 'Cache', 'winCodeSign');
  if (fs.existsSync(cacheRoot)) {
    for (const entry of fs.readdirSync(cacheRoot, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        const candidate = path.join(cacheRoot, entry.name, 'rcedit-x64.exe');
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const icoPath = path.join(context.packager.projectDir, 'resources', 'icon.ico');
  const rcedit = findRcedit();

  if (!rcedit) {
    console.warn('[afterPack] rcedit-x64.exe not found in cache; skipping PE metadata patch.');
    return;
  }
  if (!fs.existsSync(exePath) || !fs.existsSync(icoPath)) {
    console.warn('[afterPack] Missing exe or icon.ico:', exePath, icoPath);
    return;
  }

  const version = context.packager.appInfo.version || '1.1.0';
  const winVer = version.split('.').concat(['0', '0', '0', '0']).slice(0, 4).join('.');

  console.log(`[afterPack] Patching icon & PE metadata into ${path.basename(exePath)}...`);
  execFileSync(
    rcedit,
    [
      exePath,
      '--set-icon',
      icoPath,
      '--set-version-string',
      'FileDescription',
      'MSRP — Monster Siren Record PLUS',
      '--set-version-string',
      'ProductName',
      'MSRP — Monster Siren Record PLUS',
      '--set-version-string',
      'InternalName',
      'MSRP',
      '--set-version-string',
      'OriginalFilename',
      'MSRP.exe',
      '--set-version-string',
      'CompanyName',
      'MSRP',
      '--set-file-version',
      winVer,
      '--set-product-version',
      winVer,
    ],
    { stdio: 'inherit' }
  );
  console.log('[afterPack] PE icon & metadata patched successfully.');
};
