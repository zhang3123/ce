// Microsoft Word adapter built on Office.js (Word.run / context.sync).

export const wordAdapter = {
  id: 'word',
  label: 'Microsoft Word',

  async getSelectedText() {
    return Word.run(async (ctx) => {
      const sel = ctx.document.getSelection();
      sel.load('text');
      await ctx.sync();
      return sel.text || '';
    });
  },

  async getWholeText() {
    return Word.run(async (ctx) => {
      const body = ctx.document.body;
      body.load('text');
      await ctx.sync();
      return body.text || '';
    });
  },

  // Context for continuation: the current selection if any, else whole doc.
  async getContextText() {
    const sel = await this.getSelectedText();
    if (sel && sel.trim()) return sel;
    return this.getWholeText();
  },

  // Replace the current selection with `text`.
  async replaceSelection(text) {
    return Word.run(async (ctx) => {
      const sel = ctx.document.getSelection();
      sel.insertText(text, Word.InsertLocation.replace);
      await ctx.sync();
    });
  },

  // Insert `text` right after the cursor / end of current selection.
  async insertAtCursor(text) {
    return Word.run(async (ctx) => {
      const sel = ctx.document.getSelection();
      sel.insertText(text, Word.InsertLocation.end);
      await ctx.sync();
    });
  },

  // Replace the first occurrence of `original` with `replacement`.
  // Returns true if a match was found and replaced.
  async replaceFirst(original, replacement) {
    return Word.run(async (ctx) => {
      const results = ctx.document.body.search(original, { matchCase: true });
      results.load('items');
      await ctx.sync();
      if (results.items.length === 0) return false;
      results.items[0].insertText(replacement, Word.InsertLocation.replace);
      await ctx.sync();
      return true;
    });
  },
};
