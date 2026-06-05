# Office AI 助手

一个面向 **WPS 文字** 与 **Microsoft Word** 的智能写作加载项，聚焦两个最常用、且要求“好用、准确”的能力：

- **校对**：精准找出错别字、标点、语法、语病等客观错误，并**清楚展示改了哪里、为什么改**（逐处修改卡片 + 原文/修改对照高亮），可逐条或一键应用到文档。
- **续写**：基于上下文保持文体、语气、人称自然续写，结果可编辑后插入光标处。

API Key 由用户在加载项内填写，**仅保存在本机**（`localStorage`），调用时直接请求你配置的模型接口，不经过任何第三方服务器。

## 目录结构

```
office-ai/
├── public/                 # 任务窗格前端（部署对象）
│   ├── taskpane.html       # 入口页面（Word / WPS 共用）
│   ├── taskpane.css
│   ├── taskpane.js         # 由 src/ 打包生成（构建产物，未入库）
│   └── assets/             # 图标
├── src/                    # 源码（ES Modules）
│   ├── main.js             # 任务窗格控制器（UI 逻辑）
│   ├── config.js           # 设置存储 + 服务商预设
│   ├── ai-client.js        # OpenAI 兼容 chat-completions 客户端
│   ├── prompts.js          # 校对 / 续写提示词
│   ├── proofread.js        # 校对编排 + JSON 解析
│   ├── continuation.js     # 续写编排
│   ├── diff.js             # 词级 diff（用于修改对照高亮）
│   └── adapters/           # 文档读写抽象层
│       ├── index.js        # 运行环境检测（Word / WPS / 浏览器）
│       ├── word.js         # Office.js 实现
│       ├── wps.js          # WPS JSAPI 实现
│       └── demo.js         # 浏览器演示（textarea）
├── word/                   # Word 加载项（Office.js）
│   ├── manifest.xml        # 加载项清单（SourceLocation 走 HTTPS）
│   └── dist/               # Word 安装器产物（build:word 生成，未入库）
├── wps/                    # WPS 加载项（ribbon.xml + main.js，在线部署用）
├── wps-addon/              # WPS 一键安装器源（离线注入，生成 exe）
│   ├── index.html main.js ribbon.xml js/ images/   # WPS bootstrap
│   └── ui/                 # 任务窗格 UI（构建时从 public/ 复制）
├── scripts/
│   ├── build-wps.mjs       # 生成 WPS 一键安装 exe / bat
│   ├── build-word.mjs      # 生成 Word 安装 exe / bat（注册受信任目录）
│   └── 7zSD.sfx            # 7-Zip 自解压模块（生成 exe 用）
├── build.mjs               # esbuild 打包脚本
└── devserver.mjs           # 静态文件服务器
```

## 支持的模型

任何 **OpenAI 兼容**的 `chat/completions` 接口。内置预设（可在「设置」里切换或自定义）：

| 服务商 | Base URL | 默认模型 |
| --- | --- | --- |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` |
| Kimi (Moonshot) | `https://api.moonshot.cn/v1` | `moonshot-v1-8k` |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4` | `glm-4-flash` |
| 自定义 | 任意 | 任意 |

> 校对默认使用 `temperature = 0`，以提高纠错的稳定性与准确性。

## 本地开发与预览

```bash
cd office-ai
npm install

# 开发模式：打包 + 本地服务（http://localhost:3000/taskpane.html）
npm run dev

# 仅构建
npm run build

# 代码检查
npm run lint
```

在浏览器打开 <http://localhost:3000/taskpane.html> 即进入 **网页演示模式**：页面顶部会出现一个“演示文档”文本框，可直接体验校对/续写而无需安装 Word 或 WPS（先在「设置」填好 API Key）。

## 在 Microsoft Word 中加载（一键安装 exe）

与 WPS 不同，微软 Office 强制加载项页面走 **HTTPS**，无法把页面纯离线注入。
因此 Word 方案 = **HTTPS 托管任务窗格** + **本地一键安装器**（自动注册「受信任目录」），
装好后在 Word「插入 → 我的加载项 → 共享文件夹」里点一下「添加」即用。

### 1) 准备一个 HTTPS 托管地址

把 `public/`（含 `taskpane.html`、`assets/`）部署到任意 HTTPS 静态托管即可，例如
GitHub Pages、Vercel、Netlify、对象存储等。记下访问地址，如 `https://your-host.example.com`。
> API Key 只存在本机浏览器，托管页面是纯静态前端，不经任何第三方服务器。

### 2) 生成 Word 安装包（把托管地址写进清单）

```bash
cd office-ai
npm install
OFFICE_AI_HOST=https://your-host.example.com npm run build:word
```

产物在 `word/dist/`：

| 文件 | 说明 |
| --- | --- |
| `OfficeAI-Word-安装.exe` | **一键安装**：双击 → 以管理员运行 → 创建本地共享并写入受信任目录注册表 |
| `安装_Word.bat` | 免 exe 安装脚本（双击运行，会自动请求管理员权限） |
| `卸载_Word.bat` | 卸载：删除共享、注册表项与本地文件 |
| `manifest.xml` | 已写入你的 HTTPS 地址的加载项清单 |

> 安装器做了官方「[共享文件夹目录](https://learn.microsoft.com/office/dev/add-ins/testing/create-a-network-shared-folder-catalog-for-task-pane-and-content-add-ins)」旁加载的全部步骤：把 `manifest.xml` 落到
> `%LOCALAPPDATA%\OfficeAI\wef\`、用 `net share` 发布为 SMB 共享、在注册表
> `HKCU\...\WEF\TrustedCatalogs\{GUID}` 写入 `Url`(UNC) 与 `Flags=1`。需要管理员权限来创建共享。

### 3) 在 Word 中启用

1. 把 `word/dist/` 拷到 **Windows** 机器，双击 `OfficeAI-Word-安装.exe`（或 `安装_Word.bat`），同意管理员提权。
2. **完全关闭并重启 Word**。
3. 插入 → 获取加载项（我的加载项）→ **共享文件夹** → 选择「Office AI 助手」→ **添加**。
4. 在「开始」选项卡点击 **AI 校对/续写** 打开任务窗格，首次在「设置」填好 API Key。
5. 卸载：运行 `卸载_Word.bat`。

> - 也可不用安装器，手动旁加载：在「文件 → 选项 → 信任中心 → 信任中心设置 → 受信任的加载项目录」添加共享路径，再到「我的加载项 → 共享文件夹」添加。
> - Office 仅接受 **网络共享(UNC)** 作为受信任目录，故安装器需创建共享（因此需要管理员）。
> - 若没有可写 HTTPS 托管，也可临时用本地受信任证书的 `https://localhost:3000`（`npm run dev`）做开发联调。

## 在 WPS 文字中加载（一键安装 exe）★ 推荐

WPS 支持**离线加载项**：把加载项文件夹放到 `%APPDATA%\kingsoft\wps\jsaddons\`，
并在该目录的 `publish.xml` 中登记一条 `<jsplugin/>`，WPS 启动时即自动加载。
安装器就是把这两步自动化（与官方 `wpsjs build --exe` 同机制）。

### 生成安装包

```bash
cd office-ai
npm install
npm run build:wps      # 先打包 Web，再生成安装器到 wps-addon/dist/
```

产物在 `wps-addon/dist/`：

| 文件 | 说明 |
| --- | --- |
| `OfficeAI-安装.exe` | **一键安装**：双击 → 确认 → 自动注入 WPS（7-Zip 自解压，内部运行 `copy.bat`） |
| `安装_WPS.bat` | 免 exe 安装：与 `OfficeAI_<ver>/` 同级双击运行即可 |
| `卸载_WPS.bat` | 卸载：删除加载项并从 `publish.xml` 移除登记项 |
| `OfficeAI_<ver>/` | 加载项文件（bootstrap + 任务窗格 UI） |

### 使用

1. 把 `OfficeAI-安装.exe`（或整个 `wps-addon/dist/` 文件夹）拷到 **Windows** 机器。
2. 双击 `OfficeAI-安装.exe`，确认安装。
3. **重启 WPS 文字**，功能区出现「Office AI」选项卡，点击「打开 Office AI」即弹出任务窗格。
4. 首次使用在「设置」里填好 API Key 即可校对 / 续写。
5. 卸载：运行安装目录里的 `卸载_WPS.bat`（或 `wps-addon/dist/卸载_WPS.bat`）。

> - 安装/卸载用 PowerShell **合并** `publish.xml`，不会覆盖你已装的其它 WPS 加载项。
> - 需要 WPS 支持 JSAPI 加载项（专业版 / 政企版；个人版部分版本亦可）。若功能区未出现，确认 `%APPDATA%\kingsoft\wps\jsaddons\publish.xml` 中已含 `OfficeAI` 项，并重启 WPS。
> - exe 为 7-Zip 自解压包，部分杀软可能拦截；可改用 `安装_WPS.bat`。
> - `scripts/7zSD.sfx` 为 7-Zip 自解压模块（来自 7-Zip，可自由分发）。

### 在线部署方式（可选）

若你更希望走服务器在线加载项，仍可将 `public/` 与 `wps/`（`ribbon.xml`、`main.js`）
部署到同一 HTTPS 基地址，再按所用 WPS 版本的 JSSDK 文档注册在线加载项 URL。

## 工作原理（校对为什么“看得见改了什么”）

1. 提示词强约束模型**只纠错、不改写**，并要求返回结构化 JSON：完整 `corrected` 文本 + 每处 `corrections`（原文片段 / 修改后 / 类型 / 理由）。
2. 前端对 `original` 与 `corrected` 做**词级 diff**，用红色删除线 + 绿色新增高亮出全部改动，做到“一眼看出改了哪里”。
3. 每处修改以卡片展示（类型标签 + 原文→修改 + 理由），支持逐条「应用」或「应用全部」，通过文档 API 精确替换。
