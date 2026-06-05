// Browser demo adapter — backed by a <textarea id="demo-doc"> so the task pane
// can be exercised in a normal browser (or this repo's dev server) without Word
// or WPS installed. Selection maps to the textarea's selected range.

function el() {
  const node = document.getElementById('demo-doc');
  if (!node) throw new Error('演示模式需要页面中存在 #demo-doc 文本框');
  return node;
}

export const demoAdapter = {
  id: 'demo',
  label: '网页演示',

  async getSelectedText() {
    const node = el();
    const { selectionStart, selectionEnd, value } = node;
    if (selectionStart != null && selectionEnd != null && selectionEnd > selectionStart) {
      return value.slice(selectionStart, selectionEnd);
    }
    return '';
  },

  async getWholeText() {
    return el().value;
  },

  async getContextText() {
    const sel = await this.getSelectedText();
    if (sel && sel.trim()) return sel;
    return this.getWholeText();
  },

  async replaceSelection(text) {
    const node = el();
    const start = node.selectionStart ?? node.value.length;
    const end = node.selectionEnd ?? node.value.length;
    const hasSel = end > start;
    if (hasSel) {
      node.value = node.value.slice(0, start) + text + node.value.slice(end);
      node.selectionStart = start;
      node.selectionEnd = start + text.length;
    } else {
      node.value = text;
    }
  },

  async insertAtCursor(text) {
    const node = el();
    const pos = node.selectionEnd ?? node.value.length;
    node.value = node.value.slice(0, pos) + text + node.value.slice(pos);
    node.selectionStart = pos + text.length;
    node.selectionEnd = pos + text.length;
  },

  async replaceFirst(original, replacement) {
    const node = el();
    const idx = node.value.indexOf(original);
    if (idx === -1) return false;
    node.value = node.value.slice(0, idx) + replacement + node.value.slice(idx + original.length);
    return true;
  },
};
