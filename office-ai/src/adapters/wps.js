// WPS 文字 adapter built on the WPS JSAPI, whose object model mirrors VBA and
// is largely synchronous. We wrap calls in async methods for a uniform
// interface with the Word adapter.

function app() {
  // WPS injects the Writer application as window.Application; newer hosts also
  // expose window.wps.WpsApplication().
  if (typeof window.Application !== 'undefined' && window.Application) {
    return window.Application;
  }
  if (window.wps && typeof window.wps.WpsApplication === 'function') {
    return window.wps.WpsApplication();
  }
  throw new Error('未检测到 WPS 应用对象（window.Application）');
}

export const wpsAdapter = {
  id: 'wps',
  label: 'WPS 文字',

  async getSelectedText() {
    const sel = app().Selection;
    return (sel && sel.Text) || '';
  },

  async getWholeText() {
    const doc = app().ActiveDocument;
    return (doc && doc.Range().Text) || '';
  },

  async getContextText() {
    const sel = await this.getSelectedText();
    if (sel && sel.trim()) return sel;
    return this.getWholeText();
  },

  async replaceSelection(text) {
    const sel = app().Selection;
    // Setting Selection.Text replaces the selected range with the new text.
    sel.Text = text;
  },

  async insertAtCursor(text) {
    const sel = app().Selection;
    // Collapse to the end of the current selection, then type.
    // wdCollapseEnd = 0
    sel.Collapse(0);
    sel.TypeText(text);
  },

  async replaceFirst(original, replacement) {
    const find = app().Selection.Find;
    find.ClearFormatting();
    find.Text = original;
    find.Replacement.ClearFormatting();
    find.Replacement.Text = replacement;
    // Execute(FindText, MatchCase, MatchWholeWord, MatchWildcards, ...,
    //         Forward, Wrap, Format, ReplaceWith, Replace)
    // wdReplaceOne = 1, wdFindContinue = 1
    return !!find.Execute(original, true, false, false, false, false,
      true, 1, false, replacement, 1);
  },
};
