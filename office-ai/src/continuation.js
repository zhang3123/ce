// Orchestrates a continuation (续写) request.

import { chat } from './ai-client.js';
import { buildContinueMessages } from './prompts.js';

/**
 * @param {object} opts { settings, text, instruction, signal }
 * @returns {Promise<string>} the continuation text
 */
export async function continueWriting({ settings, text, instruction, signal }) {
  const messages = buildContinueMessages(text, instruction);
  const out = await chat({
    settings,
    messages,
    temperature: settings.temperature ?? 0.7,
    signal,
  });
  return out.trim();
}
