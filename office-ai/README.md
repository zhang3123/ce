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
├── word/manifest.xml       # Word 加载项清单（Office.js）
├── wps/                    # WPS 加载项（ribbon.xml + main.js）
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

## 在 Microsoft Word 中加载

Office 加载项要求所有资源走 **HTTPS**。

1. 将 `public/` 部署到一个 HTTPS 地址（或本地用受信任证书的 `https://localhost:3000`）。
2. 编辑 `word/manifest.xml`：把所有 `https://localhost:3000` 替换为你的部署地址；把 `<Id>` 换成你自己的 GUID。
3. 在 Word 中旁加载（sideload）该清单：插入 → 加载项 → 我的加载项 → 上传我的加载项。
4. 在「开始」选项卡点击 **AI 校对/续写** 打开任务窗格。

## 在 WPS 文字中加载

1. 将 `public/` 与 `wps/`（`ribbon.xml`、`main.js`）部署到同一基地址下，使 `taskpane.html` 与 `main.js` 同源可访问。
2. 按所用 WPS 版本的「WPS 加载项 JSSDK」文档注册该加载项（在线加载项 URL 或本地开发加载）。
3. WPS 功能区将出现「AI 助手」选项卡，点击「校对 / 续写」打开任务窗格。

> 不同 WPS 版本的加载项装载方式略有差异，`wps/` 下文件已按 JSSDK 约定编写，如回调未触发请对照官方文档调整。

## 工作原理（校对为什么“看得见改了什么”）

1. 提示词强约束模型**只纠错、不改写**，并要求返回结构化 JSON：完整 `corrected` 文本 + 每处 `corrections`（原文片段 / 修改后 / 类型 / 理由）。
2. 前端对 `original` 与 `corrected` 做**词级 diff**，用红色删除线 + 绿色新增高亮出全部改动，做到“一眼看出改了哪里”。
3. 每处修改以卡片展示（类型标签 + 原文→修改 + 理由），支持逐条「应用」或「应用全部」，通过文档 API 精确替换。
