/* AI Office 助手 task pane logic.
 *
 * Runs in two modes:
 *   - Office mode: when Office.js + a supported host (Word/Excel/PowerPoint) is
 *     available, read/insert text from the live document.
 *   - Standalone demo mode: in a plain browser, the textareas act as the
 *     "document" so every feature is fully usable and testable.
 */

(function () {
  "use strict";

  const state = { officeReady: false, host: null };

  function apiBase() {
    const v = document.getElementById("api-base").value.trim();
    return v ? v.replace(/\/$/, "") : "";
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(el._t);
    el._t = setTimeout(() => (el.hidden = true), 2200);
  }

  // ---- Tabs ----
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById("tab-" + tab.dataset.tab).classList.add("active");
    });
  });

  // ---- Backend config ----
  async function loadConfig() {
    try {
      const resp = await fetch(apiBase() + "/api/config");
      const cfg = await resp.json();
      document.getElementById("config-box").textContent = JSON.stringify(cfg, null, 2);
      const badge = document.getElementById("mode-badge");
      badge.textContent =
        (state.host ? state.host + " · " : "网页演示 · ") +
        (cfg.is_mock ? "Mock 模型" : cfg.provider + "/" + cfg.model);
    } catch (e) {
      document.getElementById("config-box").textContent = "无法连接后端: " + e;
    }
  }

  // ---- Document I/O (Office aware, with browser fallback) ----
  async function readSelection() {
    if (state.officeReady && state.host === "Word" && window.Word) {
      return Word.run(async (ctx) => {
        const sel = ctx.document.getSelection();
        sel.load("text");
        await ctx.sync();
        return sel.text;
      });
    }
    // Fallback: use the input textarea as the "document".
    return document.getElementById("input-text").value;
  }

  async function insertText(text, replace) {
    if (state.officeReady && state.host === "Word" && window.Word) {
      return Word.run(async (ctx) => {
        const sel = ctx.document.getSelection();
        sel.insertText(text, replace ? "Replace" : "End");
        await ctx.sync();
      });
    }
    // Fallback: append/replace in the output box.
    const out = document.getElementById("output-text");
    out.value = replace ? text : (out.value ? out.value + "\n" : "") + text;
  }

  // ---- Actions ----
  async function runAction(action, btn) {
    const text = (await readSelection()) || document.getElementById("input-text").value;
    if (!text.trim()) {
      toast("请先输入或选中文本");
      return;
    }
    const options = {};
    if (action === "translate") {
      const t = document.getElementById("target-lang").value.trim();
      if (t) options.target_lang = t;
    }
    btn && btn.classList.add("busy");
    document.getElementById("output-text").value = "处理中…";
    try {
      const resp = await fetch(apiBase() + "/api/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, text, options }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.detail || resp.statusText);
      }
      const data = await resp.json();
      document.getElementById("output-text").value = data.result;
    } catch (e) {
      document.getElementById("output-text").value = "出错: " + e.message;
      toast("请求失败");
    } finally {
      btn && btn.classList.remove("busy");
    }
  }

  document.querySelectorAll(".action").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.action;
      document.getElementById("translate-options").hidden = action !== "translate";
      runAction(action, btn);
    });
  });

  document.getElementById("btn-read-selection").addEventListener("click", async () => {
    const text = await readSelection();
    document.getElementById("input-text").value = text;
    document.getElementById("selection-hint").textContent = text
      ? `已读取 ${text.length} 字`
      : "未选中内容";
  });

  document.getElementById("btn-insert").addEventListener("click", () =>
    insertText(document.getElementById("output-text").value, false)
  );
  document.getElementById("btn-replace").addEventListener("click", () =>
    insertText(document.getElementById("output-text").value, true)
  );
  document.getElementById("btn-copy").addEventListener("click", async () => {
    await navigator.clipboard.writeText(document.getElementById("output-text").value);
    toast("已复制");
  });

  // ---- Chat ----
  const chatHistory = [];

  function appendMsg(role, content) {
    const log = document.getElementById("chat-log");
    const div = document.createElement("div");
    div.className = "msg " + role;
    div.textContent = content;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
  }

  async function sendChat() {
    const input = document.getElementById("chat-input");
    const content = input.value.trim();
    if (!content) return;
    input.value = "";
    appendMsg("user", content);
    chatHistory.push({ role: "user", content });
    try {
      const resp = await fetch(apiBase() + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: chatHistory }),
      });
      const data = await resp.json();
      const reply = data.reply || data.detail || "(无回复)";
      appendMsg("assistant", reply);
      chatHistory.push({ role: "assistant", content: reply });
    } catch (e) {
      appendMsg("assistant", "出错: " + e.message);
    }
  }

  document.getElementById("btn-send").addEventListener("click", sendChat);
  document.getElementById("chat-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendChat();
    }
  });

  // ---- Init ----
  function init() {
    loadConfig();
  }

  if (typeof Office !== "undefined" && Office.onReady) {
    Office.onReady((info) => {
      state.officeReady = true;
      state.host = info.host ? String(info.host) : null;
      init();
    });
    // If not in an Office host, onReady may still fire with host=null.
    setTimeout(() => {
      if (!state.officeReady) init();
    }, 1500);
  } else {
    init();
  }
})();
