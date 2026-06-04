// Task pane controller: wires the UI to settings, the AI client, the document
// adapter, and the proofread / continuation features.

import {
  PROVIDER_PRESETS,
  presetById,
  modelsForProvider,
  loadStore,
  saveStore,
  activeSettings,
  activeProfile,
} from './config.js';
import { getAdapter, detectHost } from './adapters/index.js';
import { proofread } from './proofread.js';
import { continueWriting } from './continuation.js';
import { diffTokens } from './diff.js';
import { AIError } from './ai-client.js';

const $ = (id) => document.getElementById(id);

let store = loadStore();
let settings = activeSettings(store);
let adapter = getAdapter();
let lastProofread = null; // { original, corrected, corrections, applied:Set }

// ---------------------------------------------------------------------------
// Generic helpers
// ---------------------------------------------------------------------------

function setStatus(node, text, kind = '') {
  node.className = `status ${kind}`.trim();
  if (kind === 'loading') {
    node.innerHTML = `<span class="spinner"></span>${escapeHtml(text)}`;
  } else {
    node.textContent = text;
  }
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function errorMessage(err) {
  if (err instanceof AIError) return err.message;
  return err && err.message ? err.message : String(err);
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

function initTabs() {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      $(`panel-${tab.dataset.panel}`).classList.add('active');
    });
  });
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

// Refresh the model-name datalist for the currently selected provider.
function renderModelOptions(provider) {
  const models = modelsForProvider(provider);
  $('model-list').innerHTML = models
    .map((m) => `<option value="${escapeHtml(m)}"></option>`)
    .join('');
}

// Rebuild the saved-config dropdown and select the active profile.
function renderProfileSelect() {
  const sel = $('set-profile');
  sel.innerHTML = store.profiles
    .map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`)
    .join('');
  sel.value = store.activeId;
}

// Fill the form fields from the active profile.
function fillFormFromActive() {
  const p = activeProfile(store);
  $('set-name').value = p.name;
  $('set-provider').value = p.provider;
  $('set-baseurl').value = p.baseUrl;
  $('set-apikey').value = p.apiKey;
  $('set-model').value = p.model;
  $('set-temperature').value = p.temperature;
  renderModelOptions(p.provider);
}

function initSettings() {
  $('set-provider').innerHTML = PROVIDER_PRESETS
    .map((p) => `<option value="${p.id}">${escapeHtml(p.label)}</option>`)
    .join('');

  renderProfileSelect();
  fillFormFromActive();

  // Switch active profile from the dropdown.
  $('set-profile').addEventListener('change', () => {
    store.activeId = $('set-profile').value;
    store = saveStore(store);
    settings = activeSettings(store);
    fillFormFromActive();
    setStatus($('set-status'), '', '');
  });

  // Create a new (blank) profile and make it active.
  $('profile-new').addEventListener('click', () => {
    const name = `配置 ${store.profiles.length + 1}`;
    const preset = presetById('deepseek');
    const id = `cfg-${Math.random().toString(36).slice(2, 9)}`;
    store.profiles.push({
      id,
      name,
      provider: 'deepseek',
      baseUrl: preset.baseUrl,
      apiKey: '',
      model: preset.model,
      temperature: 0.2,
    });
    store.activeId = id;
    store = saveStore(store);
    settings = activeSettings(store);
    renderProfileSelect();
    fillFormFromActive();
    setStatus($('set-status'), '已新建配置，请填写后保存', 'success');
  });

  // Delete the active profile (keeping at least one).
  $('profile-delete').addEventListener('click', () => {
    if (store.profiles.length <= 1) {
      setStatus($('set-status'), '至少保留一个配置', 'error');
      return;
    }
    store.profiles = store.profiles.filter((p) => p.id !== store.activeId);
    store.activeId = store.profiles[0].id;
    store = saveStore(store);
    settings = activeSettings(store);
    renderProfileSelect();
    fillFormFromActive();
    setStatus($('set-status'), '已删除配置', 'success');
  });

  // Picking a provider fills its default base URL / model + model suggestions.
  $('set-provider').addEventListener('change', () => {
    const preset = presetById($('set-provider').value);
    if (preset && preset.id !== 'custom') {
      $('set-baseurl').value = preset.baseUrl;
      $('set-model').value = preset.model;
    }
    renderModelOptions($('set-provider').value);
  });

  $('toggle-key').addEventListener('click', () => {
    const input = $('set-apikey');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    $('toggle-key').textContent = show ? '隐藏' : '显示';
  });

  $('set-save').addEventListener('click', () => {
    const temp = parseFloat($('set-temperature').value);
    const name = $('set-name').value.trim();
    const p = activeProfile(store);
    p.name = name || '未命名配置';
    p.provider = $('set-provider').value;
    p.baseUrl = $('set-baseurl').value.trim();
    p.apiKey = $('set-apikey').value.trim();
    p.model = $('set-model').value.trim();
    p.temperature = Number.isFinite(temp) ? temp : 0.2;
    store = saveStore(store);
    settings = activeSettings(store);
    renderProfileSelect();
    setStatus($('set-status'), '设置已保存', 'success');
  });
}

function requireConfigured(statusNode) {
  if (!settings.apiKey) {
    setStatus(statusNode, '请先在「设置」中填写 API Key', 'error');
    return false;
  }
  if (!settings.model || !settings.baseUrl) {
    setStatus(statusNode, '请先在「设置」中填写 API 地址与模型', 'error');
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Proofread
// ---------------------------------------------------------------------------

function renderDiff(original, corrected) {
  const ops = diffTokens(original, corrected);
  return ops.map((op) => {
    const v = escapeHtml(op.value);
    if (op.type === 'insert') return `<ins>${v}</ins>`;
    if (op.type === 'delete') return `<del>${v}</del>`;
    return v;
  }).join('');
}

function renderCorrectionCards() {
  const list = $('pf-list');
  const { corrections, applied } = lastProofread;
  if (corrections.length === 0) {
    list.innerHTML = '';
    return;
  }
  list.innerHTML = corrections.map((c, i) => {
    const isApplied = applied.has(i);
    return `
      <div class="card ${isApplied ? 'applied' : ''}" data-idx="${i}">
        <div class="card-top">
          <span class="type-tag">${escapeHtml(c.type)}</span>
        </div>
        <div class="card-change">
          <del>${escapeHtml(c.original)}</del>
          <span>→</span>
          <ins>${escapeHtml(c.suggestion)}</ins>
        </div>
        ${c.reason ? `<div class="card-reason">${escapeHtml(c.reason)}</div>` : ''}
        <div class="card-actions">
          <button class="btn small primary apply-one" data-idx="${i}" ${isApplied ? 'disabled' : ''}>
            ${isApplied ? '已应用' : '应用'}
          </button>
        </div>
      </div>`;
  }).join('');

  list.querySelectorAll('.apply-one').forEach((btn) => {
    btn.addEventListener('click', () => applyOne(parseInt(btn.dataset.idx, 10)));
  });
}

async function applyOne(idx) {
  const c = lastProofread.corrections[idx];
  if (!c) return;
  try {
    const ok = await adapter.replaceFirst(c.original, c.suggestion);
    if (!ok) {
      setStatus($('pf-status'), `未在文档中找到「${c.original}」，可能已被修改`, 'error');
      return;
    }
    lastProofread.applied.add(idx);
    renderCorrectionCards();
    setStatus($('pf-status'), '已应用该处修改', 'success');
  } catch (err) {
    setStatus($('pf-status'), `应用失败：${errorMessage(err)}`, 'error');
  }
}

async function applyAll() {
  const { corrections, applied } = lastProofread;
  let done = 0;
  let failed = 0;
  for (let i = 0; i < corrections.length; i += 1) {
    if (applied.has(i)) continue;
    const c = corrections[i];
    try {
      const ok = await adapter.replaceFirst(c.original, c.suggestion);
      if (ok) {
        applied.add(i);
        done += 1;
      } else {
        failed += 1;
      }
    } catch {
      failed += 1;
    }
  }
  renderCorrectionCards();
  const msg = `已应用 ${done} 处${failed ? `，${failed} 处未匹配` : ''}`;
  setStatus($('pf-status'), msg, failed ? 'error' : 'success');
}

async function runProofread(scope) {
  const status = $('pf-status');
  if (!requireConfigured(status)) return;
  $('pf-result').classList.add('hidden');

  let text;
  try {
    text = scope === 'selection'
      ? await adapter.getSelectedText()
      : await adapter.getWholeText();
  } catch (err) {
    setStatus(status, `读取文档失败：${errorMessage(err)}`, 'error');
    return;
  }
  if (!text || !text.trim()) {
    setStatus(status, scope === 'selection' ? '未选中任何文字' : '文档为空', 'error');
    return;
  }

  setStatus(status, '正在校对…', 'loading');
  try {
    const result = await proofread({ settings, text });
    lastProofread = { ...result, applied: new Set() };

    const n = result.corrections.length;
    const changed = result.original !== result.corrected;
    $('pf-summary').textContent = (n === 0 && !changed)
      ? '未发现明显问题'
      : `发现 ${n} 处可修改`;
    $('pf-diff').innerHTML = renderDiff(result.original, result.corrected);
    renderCorrectionCards();
    $('pf-apply-all').disabled = n === 0;
    $('pf-result').classList.remove('hidden');
    setStatus(status, '', '');
  } catch (err) {
    setStatus(status, `校对失败：${errorMessage(err)}`, 'error');
  }
}

function initProofread() {
  $('pf-selection').addEventListener('click', () => runProofread('selection'));
  $('pf-whole').addEventListener('click', () => runProofread('whole'));
  $('pf-apply-all').addEventListener('click', applyAll);
  $('pf-toggle-diff').addEventListener('click', () => {
    const box = $('pf-diff');
    const hidden = box.classList.toggle('hidden');
    document.querySelector('.diff-legend').classList.toggle('hidden', hidden);
    $('pf-toggle-diff').textContent = hidden ? '显示对照' : '隐藏对照';
  });
}

// ---------------------------------------------------------------------------
// Continuation
// ---------------------------------------------------------------------------

async function runContinue(scope) {
  const status = $('ct-status');
  if (!requireConfigured(status)) return;
  $('ct-result-wrap').classList.add('hidden');

  let text;
  try {
    text = scope === 'selection'
      ? await adapter.getSelectedText()
      : await adapter.getWholeText();
  } catch (err) {
    setStatus(status, `读取文档失败：${errorMessage(err)}`, 'error');
    return;
  }
  if (!text || !text.trim()) {
    setStatus(status, scope === 'selection' ? '未选中任何文字' : '文档为空', 'error');
    return;
  }

  setStatus(status, '正在续写…', 'loading');
  try {
    const out = await continueWriting({
      settings,
      text,
      instruction: $('ct-instruction').value,
    });
    $('ct-result').value = out;
    $('ct-result-wrap').classList.remove('hidden');
    setStatus(status, '', '');
  } catch (err) {
    setStatus(status, `续写失败：${errorMessage(err)}`, 'error');
  }
}

function initContinue() {
  $('ct-selection').addEventListener('click', () => runContinue('selection'));
  $('ct-whole').addEventListener('click', () => runContinue('whole'));
  $('ct-insert').addEventListener('click', async () => {
    const text = $('ct-result').value;
    if (!text.trim()) return;
    try {
      await adapter.insertAtCursor(text);
      setStatus($('ct-status'), '已插入到文档', 'success');
    } catch (err) {
      setStatus($('ct-status'), `插入失败：${errorMessage(err)}`, 'error');
    }
  });
  $('ct-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('ct-result').value);
      setStatus($('ct-status'), '已复制到剪贴板', 'success');
    } catch {
      setStatus($('ct-status'), '复制失败，请手动选择文本复制', 'error');
    }
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

function boot() {
  const host = detectHost();
  adapter = getAdapter(host);
  $('host-badge').textContent = adapter.label;
  if (host === 'demo') {
    $('demo-wrap').classList.remove('hidden');
  }
  initTabs();
  initSettings();
  initProofread();
  initContinue();
}

function start() {
  // WPS injects window.Application synchronously — boot immediately.
  if (typeof window.Application === 'object' && window.Application
    && 'ActiveDocument' in window.Application) {
    boot();
    return;
  }
  // Office.js (Word) or Office.js loaded in a plain browser: wait for onReady
  // so window.Word is available before host detection.
  if (window.Office && typeof window.Office.onReady === 'function') {
    window.Office.onReady(() => boot());
    return;
  }
  boot();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}
