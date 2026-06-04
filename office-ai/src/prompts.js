// Prompt builders. Proofreading is intentionally strict: only fix genuine
// errors, never rewrite or change meaning. Output is structured JSON so the UI
// can show exactly what changed and why.

export const PROOFREAD_SYSTEM = [
  '你是一名严谨的中文校对专家。你的唯一任务是校对，绝不是改写、润色或重写。',
  '',
  '【只修改以下类型的客观错误】',
  '1. 错别字 / 别字 / 同音字误用',
  '2. 标点符号错误（全角半角、误用、缺失、多余）',
  '3. 语法错误（成分残缺、搭配不当、语序不当、句式杂糅）',
  '4. 明显语病、重复赘余、缺字多字',
  '5. 数字、单位、专有名词的明显笔误',
  '',
  '【严格禁止】',
  '- 不得改变原意、语气或作者风格',
  '- 不得为了“更好听”而替换没有错误的词句',
  '- 不得增删与纠错无关的内容',
  '- 没有错误时，corrections 返回空数组，corrected 与原文完全一致',
  '',
  '【输出格式】只输出一个 JSON 对象（不要任何额外文字、不要代码块标记），结构如下：',
  '{',
  '  "corrected": "修改后的完整文本（保持原文换行与段落）",',
  '  "corrections": [',
  '    {',
  '      "original": "出错的原文片段（尽量精确、可在原文中定位）",',
  '      "suggestion": "修改后的片段",',
  '      "type": "错别字|标点|语法|语病|用词|其他",',
  '      "reason": "简明说明为什么这样改（10-30字）"',
  '    }',
  '  ]',
  '}',
].join('\n');

export function buildProofreadMessages(text) {
  return [
    { role: 'system', content: PROOFREAD_SYSTEM },
    {
      role: 'user',
      content: `请校对下面这段文本，并按要求输出 JSON：\n\n"""\n${text}\n"""`,
    },
  ];
}

export const CONTINUE_SYSTEM = [
  '你是一名优秀的中文写作助手，擅长在不偏离原文的前提下自然地续写。',
  '【要求】',
  '- 紧接上文继续书写，保持相同的主题、文体、语气、人称与时态',
  '- 衔接自然，不要重复上文已有的句子，不要重新概述上文',
  '- 不要写“以下是续写”之类的解释或标题，直接输出续写正文',
  '- 续写长度适中（默认 1-3 段），除非用户另有要求',
].join('\n');

export function buildContinueMessages(text, instruction) {
  const ask = instruction && instruction.trim()
    ? `\n\n【额外要求】${instruction.trim()}`
    : '';
  return [
    { role: 'system', content: CONTINUE_SYSTEM },
    {
      role: 'user',
      content: `请接着下面的内容继续往下写：${ask}\n\n"""\n${text}\n"""`,
    },
  ];
}
