// Orchestrates a proofreading request: build prompt, call the model, parse the
// structured JSON robustly, and return a normalised result for the UI.

import { chat } from './ai-client.js';
import { buildProofreadMessages } from './prompts.js';

const VALID_TYPES = ['错别字', '标点', '语法', '语病', '用词', '其他'];

/** Extract the first balanced JSON object from a string. */
export function extractJsonObject(raw) {
  if (!raw) return null;
  let text = raw.trim();
  // Strip ```json ... ``` fences if present.
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') {
      inStr = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        const slice = text.slice(start, i + 1);
        try {
          return JSON.parse(slice);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function normalizeCorrections(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((c) => ({
      original: typeof c.original === 'string' ? c.original : '',
      suggestion: typeof c.suggestion === 'string' ? c.suggestion : '',
      type: VALID_TYPES.includes(c.type) ? c.type : '其他',
      reason: typeof c.reason === 'string' ? c.reason : '',
    }))
    .filter((c) => c.original !== '' || c.suggestion !== '');
}

/**
 * @param {object} opts { settings, text, signal }
 * @returns {Promise<{original:string, corrected:string, corrections:Array}>}
 */
export async function proofread({ settings, text, signal }) {
  const messages = buildProofreadMessages(text);
  const raw = await chat({ settings, messages, json: true, temperature: 0, signal });

  const parsed = extractJsonObject(raw);
  if (!parsed) {
    throw new Error('模型未返回可解析的 JSON 结果，请重试或更换模型。');
  }

  const corrected = typeof parsed.corrected === 'string' ? parsed.corrected : text;
  return {
    original: text,
    corrected,
    corrections: normalizeCorrections(parsed.corrections),
  };
}
