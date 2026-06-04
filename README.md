# AI Office 助手

一个**自托管、可商用、代码完全归你**的 AI Office 助手。包含:

- **后端**(`backend/`):FastAPI 服务,代理大模型调用,API Key 只放在服务端。
- **前端**(`frontend/`):Office 加载项任务窗格(Office.js),可在 **Word/WPS** 中使用;同时支持**独立网页演示模式**,不装 Office 也能在浏览器里完整体验。

> 本项目为从零编写的原创实现,不包含、不反编译、不复制任何第三方专有软件的代码或资源。

## 功能

| 功能 | 说明 |
| --- | --- |
| 润色 | 优化用词与语句,保持原意与语言 |
| 改写 | 换一种表达方式 |
| 翻译 | 可指定目标语言,默认中⇄英自动 |
| 总结 | 提炼要点 |
| 续写 | 顺着上文自然续写 |
| 纠错 | 修正拼写/语法/标点并列出改动 |
| Excel 公式 | 自然语言 → Excel 公式 |
| PPT 大纲 | 主题 → 结构化大纲 |
| 对话 | 通用问答 |

## 支持的模型

任何 **OpenAI 兼容**的 chat-completions 接口,内置预设:

| provider | 默认 base_url | 默认模型 |
| --- | --- | --- |
| `openai` | https://api.openai.com/v1 | gpt-4o-mini |
| `deepseek` | https://api.deepseek.com/v1 | deepseek-chat |
| `tongyi` | https://dashscope.aliyuncs.com/compatible-mode/v1 | qwen-plus |
| `kimi` | https://api.moonshot.cn/v1 | moonshot-v1-8k |
| `mock` | (内置离线) | mock |

**未配置密钥时默认使用 `mock`**,返回确定性的示例输出,方便离线开发与测试。

## 快速开始

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"

# 离线 mock 模式(无需密钥)
uvicorn app.main:app --reload --port 8000

# 或接入真实模型,例如 DeepSeek:
AI_PROVIDER=deepseek AI_API_KEY=sk-xxx uvicorn app.main:app --port 8000
```

打开 <http://localhost:8000/> 即为任务窗格的**网页演示模式**。

### 配置项(环境变量)

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `AI_PROVIDER` | `mock` | `openai`/`deepseek`/`tongyi`/`kimi`/`mock` |
| `AI_API_KEY` | 空 | 上游模型密钥(`mock` 不需要) |
| `AI_BASE_URL` | 预设 | 覆盖 base_url |
| `AI_MODEL` | 预设 | 覆盖模型名 |
| `AI_TEMPERATURE` | `0.7` | 采样温度 |

## 在 Word / WPS 中使用

1. 把后端部署到一个 **HTTPS** 地址(Office 加载项要求 HTTPS)。
2. 编辑 `frontend/manifest.xml`,把 `https://localhost:8000` 换成你的公网地址,并替换 `Id` 为你自己的 GUID。
3. 在 Word 中 **侧载(sideload)** 该 manifest:插入 → 我的加载项 → 上传我的加载项。
4. 任务窗格会自动读取选区文本,处理后可一键插入/替换。

> WPS 同样支持 Office.js 加载项,加载方式参考 WPS 加载项文档。

## API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |
| GET | `/api/config` | 当前 provider/model |
| POST | `/api/process` | `{action, text, options}` → `{result}` |
| POST | `/api/chat` | `{messages:[...]}` → `{reply}` |

## 测试

```bash
cd backend
pip install -e ".[dev]"
pytest -q
```

## 目录结构

```
backend/
  app/
    main.py        FastAPI 应用 + 静态前端
    config.py      provider 预设与环境变量
    providers.py   OpenAI 兼容 client + mock
    prompts.py     各功能提示词
    schemas.py     请求/响应模型
  tests/test_api.py
frontend/
  taskpane.html / taskpane.js / styles.css
  manifest.xml     Office 加载项清单
```
