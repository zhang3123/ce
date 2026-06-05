// Minimal OpenAI-compatible chat-completions client used by both the Word and
// WPS task panes. Calls run directly from the add-in webview to the configured
// endpoint using the user's API key — no intermediary server.

export class AIError extends Error {
  constructor(message, { status } = {}) {
    super(message);
    this.name = 'AIError';
    this.status = status;
  }
}

function endpoint(baseUrl) {
  const trimmed = (baseUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) throw new AIError('未配置 API 地址（base URL）');
  // Allow users to paste either ".../v1" or the full chat-completions URL.
  if (/\/chat\/completions$/.test(trimmed)) return trimmed;
  return `${trimmed}/chat/completions`;
}

/**
 * Send a chat-completion request.
 * @param {object} opts
 * @param {object} opts.settings  { baseUrl, apiKey, model, temperature }
 * @param {Array<{role:string, content:string}>} opts.messages
 * @param {boolean} [opts.json]   request a JSON object response
 * @param {number} [opts.temperature]
 * @param {AbortSignal} [opts.signal]
 * @returns {Promise<string>} assistant message content
 */
export async function chat({ settings, messages, json = false, temperature, signal }) {
  if (!settings || !settings.apiKey) {
    throw new AIError('请先在「设置」中填写 API Key');
  }
  if (!settings.model) {
    throw new AIError('请先在「设置」中填写模型名称');
  }

  const body = {
    model: settings.model,
    messages,
    temperature: temperature ?? settings.temperature ?? 0.2,
    stream: false,
  };
  if (json) {
    body.response_format = { type: 'json_object' };
  }

  let resp;
  try {
    resp = await fetch(endpoint(settings.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey}`,
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    // Network/CORS failures surface here as a generic TypeError.
    throw new AIError(
      `网络请求失败：${err.message}。若为浏览器跨域(CORS)限制，请改用支持跨域的服务地址或自建代理。`,
    );
  }

  if (!resp.ok) {
    let detail = '';
    try {
      const data = await resp.json();
      detail = data?.error?.message || JSON.stringify(data);
    } catch {
      detail = await resp.text().catch(() => '');
    }
    throw new AIError(`接口返回 ${resp.status}：${detail || resp.statusText}`, {
      status: resp.status,
    });
  }

  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') {
    throw new AIError('接口响应解析失败：缺少 choices[0].message.content');
  }
  return content;
}
