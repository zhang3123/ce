// Builds the WPS 文字 one-click installer.
//
// Output (office-ai/wps-addon/dist/):
//   OfficeAI-安装.exe   双击即把加载项注入 WPS（7-Zip 自解压，运行内置 copy.bat）
//   安装_WPS.bat        免 exe 的安装脚本（与 OfficeAI_<ver>/ 同级放置）
//   卸载_WPS.bat        卸载脚本
//   OfficeAI_<ver>/     加载项文件（bootstrap + 任务窗格 UI）
//
// 注入方式（与官方 wpsjs 一致）：把 OfficeAI_<ver>/ 复制到
//   %APPDATA%\kingsoft\wps\jsaddons\，并在该目录的 publish.xml 中登记一条
//   <jsplugin .../>，WPS 启动时自动加载。安装/卸载用 PowerShell 合并 publish.xml，
//   不会覆盖你已安装的其它加载项。
//
// 用法：node scripts/build-wps.mjs   （会先执行 web 构建）

import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const sevenBin = require('7zip-bin');
const Seven = require('node-7z');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const addonDir = path.join(root, 'wps-addon');
const publicDir = path.join(root, 'public');
const stageDir = path.join(addonDir, '.build');
const distDir = path.join(addonDir, 'dist');

const pkg = JSON.parse(fs.readFileSync(path.join(addonDir, 'package.json'), 'utf8'));
const NAME = pkg.name; // OfficeAI
const VER = pkg.version; // 1.0.0
const TYPE = pkg.addonType || 'wps';
const FOLDER = `${NAME}_${VER}`;

function rmrf(p) {
  fs.rmSync(p, { recursive: true, force: true });
}

// 1) Build the web bundle so public/taskpane.js is fresh.
console.log('› 构建 Web 资源 (esbuild) …');
execFileSync(process.execPath, [path.join(root, 'build.mjs')], { stdio: 'inherit', cwd: root });

// 2) Copy the task pane UI into the addon's ui/ folder.
console.log('› 同步任务窗格 UI → wps-addon/ui/ …');
for (const f of ['taskpane.html', 'taskpane.css', 'taskpane.js']) {
  fs.copyFileSync(path.join(publicDir, f), path.join(addonDir, 'ui', f));
}

// 3) Stage the addon folder (OfficeAI_<ver>/) excluding build artefacts.
console.log('› 组装加载项目录 …');
rmrf(stageDir);
rmrf(distDir);
fs.mkdirSync(stageDir, { recursive: true });
fs.mkdirSync(distDir, { recursive: true });

const folderStage = path.join(stageDir, FOLDER);
const SKIP = new Set(['package.json', 'dist', '.build', 'node_modules', '.git']);
for (const name of fs.readdirSync(addonDir)) {
  if (SKIP.has(name)) continue;
  fs.cpSync(path.join(addonDir, name), path.join(folderStage, name), { recursive: true });
}
// Drop the ui/.gitkeep placeholder from the shipped folder.
rmrf(path.join(folderStage, 'ui', '.gitkeep'));

// 4) Write installer helper scripts into the stage.
const installBat = `@echo off
chcp 65001 >nul
setlocal
set "NAME=${NAME}"
set "VER=${VER}"
set "DEST=%APPDATA%\\kingsoft\\wps\\jsaddons"
echo 正在安装 Office AI 加载项到 WPS ...
if not exist "%DEST%" mkdir "%DEST%"
xcopy /E /I /Y "%~dp0%NAME%_%VER%" "%DEST%\\%NAME%_%VER%" >nul
copy /Y "%~dp0卸载_WPS.bat" "%DEST%\\%NAME%_%VER%\\" >nul
copy /Y "%~dp0publish-edit.ps1" "%DEST%\\%NAME%_%VER%\\" >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0publish-edit.ps1" -Action add -Dest "%DEST%" -Name "%NAME%" -Ver "%VER%" -Type "${TYPE}"
echo.
echo 安装完成！请重启 WPS 文字，在功能区找到 "Office AI" 选项卡。
pause
`;

const uninstallBat = `@echo off
chcp 65001 >nul
setlocal
set "NAME=${NAME}"
set "VER=${VER}"
set "DEST=%APPDATA%\\kingsoft\\wps\\jsaddons"
echo 正在卸载 Office AI 加载项 ...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0publish-edit.ps1" -Action remove -Dest "%DEST%" -Name "%NAME%"
if exist "%DEST%\\%NAME%_%VER%" rmdir /S /Q "%DEST%\\%NAME%_%VER%"
echo.
echo 卸载完成，请重启 WPS 文字。
pause
`;

// PowerShell that adds/removes a <jsplugin> entry in publish.xml without
// disturbing other installed add-ins.
const publishPs1 = `param(
  [Parameter(Mandatory=$true)][ValidateSet('add','remove')][string]$Action,
  [Parameter(Mandatory=$true)][string]$Dest,
  [Parameter(Mandatory=$true)][string]$Name,
  [string]$Ver = '',
  [string]$Type = 'wps'
)
$ErrorActionPreference = 'Stop'
$xmlPath = Join-Path $Dest 'publish.xml'
if (Test-Path $xmlPath) {
  [xml]$doc = Get-Content -Raw -LiteralPath $xmlPath
} else {
  [xml]$doc = '<?xml version="1.0" encoding="UTF-8"?><jsplugins></jsplugins>'
}
if ($null -eq $doc.jsplugins) {
  $root = $doc.CreateElement('jsplugins'); [void]$doc.AppendChild($root)
}
# Remove any existing entry with the same name.
$dupes = @($doc.jsplugins.ChildNodes | Where-Object { $_.Name -eq 'jsplugin' -and $_.name -eq $Name })
foreach ($d in $dupes) { [void]$doc.jsplugins.RemoveChild($d) }
if ($Action -eq 'add') {
  $node = $doc.CreateElement('jsplugin')
  $node.SetAttribute('name', $Name)
  $node.SetAttribute('type', $Type)
  $node.SetAttribute('url', "$($Name)_$($Ver)")
  $node.SetAttribute('version', $Ver)
  $node.SetAttribute('enable', 'enable_dev')
  $node.SetAttribute('install', 'null')
  [void]$doc.jsplugins.AppendChild($node)
}
$doc.Save($xmlPath)
Write-Host "publish.xml 已更新: $xmlPath"
`;

fs.writeFileSync(path.join(stageDir, 'publish-edit.ps1'), publishPs1, 'utf8');
fs.writeFileSync(path.join(stageDir, '卸载_WPS.bat'), uninstallBat, 'utf8');
// copy.bat is the script the SFX runs on launch (same as install).
fs.writeFileSync(path.join(stageDir, 'copy.bat'), installBat, 'utf8');
// A friendlier name for the no-exe path.
fs.writeFileSync(path.join(stageDir, '安装_WPS.bat'), installBat, 'utf8');

// 5) Create the 7z payload (folder + scripts).
console.log('› 打包 7z …');
// npm doesn't always preserve the exec bit on the bundled 7za (POSIX only).
if (process.platform !== 'win32') {
  try { fs.chmodSync(sevenBin.path7za, 0o755); } catch { /* ignore */ }
}
const payload = path.join(stageDir, 'payload.7z');
await new Promise((resolve, reject) => {
  const stream = Seven.add(
    payload,
    [
      path.join(stageDir, 'copy.bat'),
      path.join(stageDir, '安装_WPS.bat'),
      path.join(stageDir, '卸载_WPS.bat'),
      path.join(stageDir, 'publish-edit.ps1'),
      folderStage,
    ],
    { recursive: false, $bin: sevenBin.path7za },
  );
  stream.on('end', resolve);
  stream.on('error', reject);
});

// 6) Concatenate the 7-Zip SFX module + config + payload → .exe
console.log('› 生成自解压 exe …');
const sfx = fs.readFileSync(path.join(here, '7zSD.sfx'));
const sfxConfig = Buffer.from(
  `;!@Install@!UTF-8!
Title="安装 Office AI for WPS"
BeginPrompt="确定将 Office AI 加载项安装到 WPS 吗？安装后重启 WPS 文字即可在功能区看到 Office AI。"
RunProgram="copy.bat"
;!@InstallEnd@!
`,
  'utf8',
);
const exePath = path.join(distDir, 'OfficeAI-安装.exe');
fs.writeFileSync(exePath, Buffer.concat([sfx, sfxConfig, fs.readFileSync(payload)]));

// 7) Also emit the no-exe (portable) install set into dist/.
console.log('› 输出免 exe 安装包 …');
fs.cpSync(folderStage, path.join(distDir, FOLDER), { recursive: true });
for (const f of ['安装_WPS.bat', '卸载_WPS.bat', 'publish-edit.ps1']) {
  fs.copyFileSync(path.join(stageDir, f), path.join(distDir, f));
}

// Clean up the staging dir.
rmrf(stageDir);

const sizeKB = Math.round(fs.statSync(exePath).size / 1024);
console.log(`\n完成 ✓  ${path.relative(root, exePath)}  (${sizeKB} KB)`);
console.log(`     ${path.relative(root, distDir)}/ 下同时提供免 exe 的 安装_WPS.bat / 卸载_WPS.bat`);
await Promise.resolve();
