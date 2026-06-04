// Dependency-free token-level diff used to visualise exactly what proofreading
// changed. Tokenisation treats each CJK character as its own token while
// keeping runs of latin letters/digits together, which gives clean diffs for
// mixed Chinese/English text.

const TOKEN_RE = /[A-Za-z0-9_]+|\s+|[\u4e00-\u9fff]|[\u3040-\u30ff]|[^\s]/g;

export function tokenize(text) {
  return text.match(TOKEN_RE) || [];
}

/**
 * Compute a token-level diff between two strings.
 * @returns {Array<{type:'equal'|'insert'|'delete', value:string}>}
 */
export function diffTokens(oldText, newText) {
  const a = tokenize(oldText);
  const b = tokenize(newText);
  const n = a.length;
  const m = b.length;

  // LCS length table. Fine for paragraph-sized inputs (proofreading scope).
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j]
        ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const ops = [];
  let i = 0;
  let j = 0;
  const push = (type, value) => {
    const last = ops[ops.length - 1];
    if (last && last.type === type) last.value += value;
    else ops.push({ type, value });
  };

  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push('equal', a[i]);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      push('delete', a[i]);
      i += 1;
    } else {
      push('insert', b[j]);
      j += 1;
    }
  }
  while (i < n) {
    push('delete', a[i]);
    i += 1;
  }
  while (j < m) {
    push('insert', b[j]);
    j += 1;
  }
  return ops;
}

/** True when the two texts differ in any way. */
export function hasChanges(oldText, newText) {
  return oldText !== newText;
}
