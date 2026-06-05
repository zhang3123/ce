// Builds the Microsoft Word installer (trusted network-share catalog).
//
// Output (office-ai/word/dist/):
//   OfficeAI-Word-安装.exe   双击即注册 Word 加载项（7-Zip 自解压，运行内置 copy.bat）
//   安装_Word.bat            免 exe 的安装脚本
//   卸载_Word.bat            卸载脚本
//   manifest.xml             Word 加载项清单（SourceLocation 指向 HTTPS 托管页面）
//
// 注入方式（微软官方「共享文件夹目录」旁加载）：
//   1) 把 manifest.xml 落到本地 %LOCALAPPDATA%\OfficeAI\wef\
//   2) 将该目录以 SMB 共享发布（net share，需要管理员），得到 UNC 路径
//   3) 在注册表 HKCU\...\WEF\TrustedCatalogs\{GUID} 写入 Url=UNC、Flags=1
//   于是 Word「插入 → 我的加载项 → 共享文件夹」中出现 Office AI，点「添加」即用。
//   加载项页面（taskpane.html）本身由 manifest 里的 HTTPS 地址托管（Office 强制 HTTPS）。
//
// 用法：node scripts/build-word.mjs   （会先执行 web 构建）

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
const wordDir = path.join(root, 'word');
const stageDir = path.join(wordDir, '.build');
const distDir = path.join(wordDir, 'dist');

// 受信任目录的注册表 GUID（与 manifest 内的 <Id> 不同，二者皆固定）。
const CATALOG_GUID = '{96b06caf-c78a-46a9-8516-f236c83058e8}';
const SHARE = 'OfficeAIWef';

function rmrf(p) {
  fs.rmSync(p, { recursive: true, force: true });
}

// 1) Build the web bundle (taskpane.* under public/) so a fresh copy is hosted.
console.log('› 构建 Web 资源 (esbuild) …');
execFileSync(process.execPath, [path.join(root, 'build.mjs')], { stdio: 'inherit', cwd: root });

// 2) Resolve the HTTPS host that serves the task pane and rewrite the manifest.
//    优先级：--host=... 命令行参数 > OFFICE_AI_HOST 环境变量 > manifest 原值。
//    例：OFFICE_AI_HOST=https://abc.devinapps.com npm run build:word
const hostArg = process.argv.find((a) => a.startsWith('--host='));
let host = hostArg ? hostArg.slice('--host='.length) : (process.env.OFFICE_AI_HOST || '');
host = host.replace(/\/+$/, ''); // 去掉结尾斜杠

const manifestPath = path.join(wordDir, 'manifest.xml');
let manifestXml = fs.readFileSync(manifestPath, 'utf8');
if (host) {
  if (!/^https:\/\//i.test(host)) {
    console.error(`✗ OFFICE_AI_HOST 必须是 https:// 开头：${host}`);
    process.exit(1);
  }
  manifestXml = manifestXml.replace(/https:\/\/localhost:3000/g, host);
  console.log(`› 已将 manifest 的托管地址设为 ${host}`);
}
if (manifestXml.includes('localhost')) {
  console.warn(
    '⚠ 警告: manifest 仍包含 "localhost"。请用 OFFICE_AI_HOST=你的HTTPS地址 重新构建，\n' +
    '  或手动编辑 word/manifest.xml，否则 Word 无法加载任务窗格。',
  );
}

// 3) Stage installer scripts + manifest.
console.log('› 组装 Word 安装包 …');
rmrf(stageDir);
rmrf(distDir);
fs.mkdirSync(stageDir, { recursive: true });
fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(path.join(stageDir, 'manifest.xml'), manifestXml, 'utf8');

// Self-elevating install script: create the share + write the trusted-catalog
// registry key, then tell the user how to insert the add-in in Word.
const installBat = `@echo off
chcp 65001 >nul
net session >nul 2>&1
if %errorlevel% NEQ 0 (
  echo 需要管理员权限以创建网络共享，正在请求 ...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
setlocal
set "SHARE=${SHARE}"
set "DIR=%LOCALAPPDATA%\\OfficeAI\\wef"
set "GUID=${CATALOG_GUID}"
echo 正在安装 Office AI for Word ...
if not exist "%DIR%" mkdir "%DIR%"
copy /Y "%~dp0manifest.xml" "%DIR%\\manifest.xml" >nul
net share %SHARE% >nul 2>&1
if errorlevel 1 net share %SHARE%="%DIR%" /GRANT:%USERNAME%,READ >nul
set "UNC=\\\\%COMPUTERNAME%\\%SHARE%"
reg add "HKCU\\Software\\Microsoft\\Office\\16.0\\WEF\\TrustedCatalogs\\%GUID%" /v Id /t REG_SZ /d "%GUID%" /f >nul
reg add "HKCU\\Software\\Microsoft\\Office\\16.0\\WEF\\TrustedCatalogs\\%GUID%" /v Url /t REG_SZ /d "%UNC%" /f >nul
reg add "HKCU\\Software\\Microsoft\\Office\\16.0\\WEF\\TrustedCatalogs\\%GUID%" /v Flags /t REG_DWORD /d 1 /f >nul
echo.
echo 安装完成！请按以下步骤启用：
echo   1) 完全关闭并重启 Word
echo   2) 插入 -^> 获取加载项（我的加载项）-^> 共享文件夹
echo   3) 选择 "Office AI 助手" -^> 添加
echo.
pause
`;

const uninstallBat = `@echo off
chcp 65001 >nul
net session >nul 2>&1
if %errorlevel% NEQ 0 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
setlocal
set "SHARE=${SHARE}"
set "DIR=%LOCALAPPDATA%\\OfficeAI\\wef"
set "GUID=${CATALOG_GUID}"
echo 正在卸载 Office AI for Word ...
reg delete "HKCU\\Software\\Microsoft\\Office\\16.0\\WEF\\TrustedCatalogs\\%GUID%" /f >nul 2>&1
net share %SHARE% /delete /y >nul 2>&1
if exist "%DIR%" rmdir /S /Q "%DIR%"
echo.
echo 卸载完成，请重启 Word。
pause
`;

fs.writeFileSync(path.join(stageDir, 'copy.bat'), installBat, 'utf8');
fs.writeFileSync(path.join(stageDir, '安装_Word.bat'), installBat, 'utf8');
fs.writeFileSync(path.join(stageDir, '卸载_Word.bat'), uninstallBat, 'utf8');

// 4) Create the 7z payload.
console.log('› 打包 7z …');
if (process.platform !== 'win32') {
  try { fs.chmodSync(sevenBin.path7za, 0o755); } catch { /* ignore */ }
}
const payload = path.join(stageDir, 'payload.7z');
await new Promise((resolve, reject) => {
  const stream = Seven.add(
    payload,
    [
      path.join(stageDir, 'copy.bat'),
      path.join(stageDir, '安装_Word.bat'),
      path.join(stageDir, '卸载_Word.bat'),
      path.join(stageDir, 'manifest.xml'),
    ],
    { recursive: false, $bin: sevenBin.path7za },
  );
  stream.on('end', resolve);
  stream.on('error', reject);
});

// 5) Concatenate the 7-Zip SFX module + config + payload → .exe
console.log('› 生成自解压 exe …');
const sfx = fs.readFileSync(path.join(here, '7zSD.sfx'));
const sfxConfig = Buffer.from(
  `;!@Install@!UTF-8!
Title="安装 Office AI for Word"
BeginPrompt="确定注册 Office AI 加载项到 Word 吗？将创建本地共享并写入受信任目录，随后在 Word「插入→我的加载项→共享文件夹」中添加。"
RunProgram="copy.bat"
;!@InstallEnd@!
`,
  'utf8',
);
const exePath = path.join(distDir, 'OfficeAI-Word-安装.exe');
fs.writeFileSync(exePath, Buffer.concat([sfx, sfxConfig, fs.readFileSync(payload)]));

// 6) Also emit the no-exe (portable) install set into dist/.
console.log('› 输出免 exe 安装包 …');
for (const f of ['安装_Word.bat', '卸载_Word.bat', 'manifest.xml']) {
  fs.copyFileSync(path.join(stageDir, f), path.join(distDir, f));
}

rmrf(stageDir);

const sizeKB = Math.round(fs.statSync(exePath).size / 1024);
console.log(`\n完成 ✓  ${path.relative(root, exePath)}  (${sizeKB} KB)`);
console.log(`     ${path.relative(root, distDir)}/ 下同时提供免 exe 的 安装_Word.bat / 卸载_Word.bat`);
await Promise.resolve();
