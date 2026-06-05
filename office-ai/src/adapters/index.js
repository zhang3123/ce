// Host detection. Picks the right document adapter for the runtime:
//  - WPS 文字   → wpsAdapter   (window.Application / window.wps)
//  - MS Word    → wordAdapter  (Office.js + Word)
//  - browser    → demoAdapter  (textarea fallback for local testing)

import { wordAdapter } from './word.js';
import { wpsAdapter } from './wps.js';
import { demoAdapter } from './demo.js';

export function detectHost() {
  // WPS injects an Application object that exposes a Word-like object model.
  if (typeof window !== 'undefined') {
    if (window.wps && typeof window.wps.WpsApplication === 'function') return 'wps';
    if (window.Application && typeof window.Application === 'object'
      && 'ActiveDocument' in window.Application) {
      return 'wps';
    }
    // Office.js: Word global + initialised Office context.
    if (typeof window.Word !== 'undefined' && window.Office && window.Office.context) {
      return 'word';
    }
  }
  return 'demo';
}

const REGISTRY = {
  word: wordAdapter,
  wps: wpsAdapter,
  demo: demoAdapter,
};

export function getAdapter(hostOverride) {
  const host = hostOverride || detectHost();
  return REGISTRY[host] || demoAdapter;
}
