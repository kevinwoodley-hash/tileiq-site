// TileIQ assistant: the chat panel on tile-iq.com. Loaded by site.js when the "Ask TileIQ" button
// is first tapped. Talks to the worker's /api/assistant/*; the instructions, knowledge base and
// keys all live there, never here.
// Kept in this tab only (sessionStorage): the conversation and a 2-hour visitor token. Nothing
// is stored on our side except counts. Analytics events only with the visitor's consent, and
// never the text of a question or answer.
(() => {
  if (window.tileiqAssistant) return;
  const API = "https://damp-bread-e0f9.kevin-woodley.workers.dev/api/assistant/";
  const SUPPORT_STATUS = "https://damp-bread-e0f9.kevin-woodley.workers.dev/api/support/status";
  const STORE = "tq-assistant-chat";
  const MAX_LEN = 1500;
  const OK_HOST = /^https:\/\/(tile-iq\.com|www\.tile-iq\.com|www\.gov\.uk|gov\.uk|apps\.apple\.com|play\.google\.com)(\/|$)/i;

  // kevin: a live chat with Kevin after "Talk to Kevin" ({ t: thread token, email, msgs, at })
  let state = { messages: [], token: null, exp: 0, rated: {}, kevin: null };
  try { const s = JSON.parse(sessionStorage.getItem(STORE) || "null"); if (s && Array.isArray(s.messages)) state = { ...state, ...s }; } catch (e) {}
  const save = () => { try { sessionStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} };

  let status = null, launcher = null, el = {}, busy = false, tsWidget = null, tsWaiters = [];

  // ── Analytics: only with consent, and never the words typed ─────────────
  function track(name, props) {
    const p = Object.assign({ page: location.pathname }, props || {});
    try { if (window.tileiqConsent && window.tileiqConsent.get() === "granted") {
      if (window.posthog && window.posthog.__loaded) window.posthog.capture(name, p);
      if (typeof window.gtag === "function") window.gtag("event", name, p);
    } } catch (e) {}
  }

  // ── Suggested questions for the page they're on ─────────────────────────
  function suggestions() {
    const p = location.pathname;
    if (/calculator/.test(p)) return ["How much adhesive do I need per m²?", "How much wastage should I allow?", "Can TileIQ do this for a whole job?", "How do I price the labour?"];
    if (/^\/guides\/tileiq-vs-/.test(p)) return ["What makes TileIQ different?", "How much does TileIQ cost?", "Can I try it without signing up?", "Does it work on iPhone and Android?"];
    if (/^\/guides\/|^\/blog\//.test(p)) return ["How do I price a bathroom tiling job?", "How much does a tiler charge per m²?", "What is CIS and how does TileIQ handle it?", "Can I try TileIQ without signing up?"];
    if (/invoice|money/.test(p)) return ["Can I send CIS invoices?", "Does TileIQ connect to Xero or QuickBooks?", "Can it scan receipts?", "Does TileIQ do Making Tax Digital?"];
    return ["What does TileIQ do?", "Can I try it without signing up?", "How much does it cost?", "Does it work with a Leica Disto?"];
  }

  // ── Safe rendering: text only, with **bold**, "- " lists and allowed links ─
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  function inline(s) {
    return esc(s)
      .replace(/\[([^\]]{1,120})\]\((https:\/\/[^)\s"]{1,300})\)/g, (all, label, href) => {
        if (!OK_HOST.test(href)) return label;
        const own = /^https:\/\/(www\.)?tile-iq\.com/i.test(href);
        return `<a href="${href}"${own ? "" : ' target="_blank" rel="noopener"'} data-tq-link>${label}</a>`;
      })
      .replace(/\*\*([^*]{1,200})\*\*/g, "<strong>$1</strong>");
  }
  function md(text) {
    const out = []; let list = null;
    String(text).split(/\n/).forEach(line => {
      const m = line.match(/^\s*[-•*]\s+(.*)$/);
      if (m) { if (!list) { list = []; out.push(list); } list.push(m[1]); return; }
      list = null;
      if (line.trim()) out.push(line.trim());
    });
    return out.map(b => Array.isArray(b) ? "<ul>" + b.map(li => "<li>" + inline(li) + "</li>").join("") + "</ul>" : "<p>" + inline(b) + "</p>").join("");
  }

  // ── The panel ───────────────────────────────────────────────────────────
  function build() {
    const box = document.createElement("section");
    box.className = "tq-chat";
    box.hidden = true;
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "TileIQ assistant");
    box.innerHTML =
      '<div class="tq-chat-head"><div class="tq-chat-title"><strong>TileIQ assistant</strong><span>Answers about TileIQ and tiling. Can make mistakes.</span></div>' +
      '<button type="button" data-act="restart" title="Start a new chat">New chat</button>' +
      '<button type="button" data-act="min" aria-label="Minimise" title="Minimise">&#8211;</button>' +
      '<button type="button" data-act="close" class="tq-x" aria-label="Close and end the chat" title="Close and end the chat">&times;</button></div>' +
      '<div class="tq-chat-log" aria-live="polite"></div>' +
      '<div class="tq-chat-foot"><div class="tq-ts"></div><form class="tq-form"><label class="sr-only" for="tq-q" style="position:absolute;left:-9999px">Your question</label>' +
      '<textarea id="tq-q" rows="1" maxlength="' + MAX_LEN + '" placeholder="Ask about TileIQ or tiling…" autocomplete="off"></textarea>' +
      '<button type="submit">Send</button></form>' +
      '<p class="tq-kevin-line"><button type="button" data-act="kevin" class="tq-kevin">Talk to Kevin</button> <span>Prefer a person? Leave a message and Kevin replies here or by email.</span></p>' +
      '<p class="tq-legal">Don\'t include customers\' details. Questions go to our AI provider to answer them; we don\'t keep them. <a href="/privacy.html#assistant">Privacy</a></p></div>';
    document.body.appendChild(box);
    el = { box, log: box.querySelector(".tq-chat-log"), form: box.querySelector("form"), input: box.querySelector("textarea"),
      send: box.querySelector('button[type="submit"]'), ts: box.querySelector(".tq-ts") };
    box.querySelector('[data-act="restart"]').addEventListener("click", restart);
    box.querySelector('[data-act="min"]').addEventListener("click", () => close(false));
    box.querySelector('[data-act="close"]').addEventListener("click", () => close(true));
    box.querySelector('[data-act="kevin"]').addEventListener("click", kevinForm);
    box.addEventListener("keydown", e => { if (e.key === "Escape") close(false); });
    el.form.addEventListener("submit", e => { e.preventDefault(); ask(el.input.value); });
    el.input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(el.input.value); } });
    el.input.addEventListener("input", () => { el.input.style.height = "auto"; el.input.style.height = Math.min(el.input.scrollHeight, 120) + "px"; });
    el.log.addEventListener("click", e => {
      const s = e.target.closest("[data-suggest]");
      if (s) return ask(s.textContent, true);
      const a = e.target.closest("a[data-tq-link]");
      if (a) track("assistant_link_clicked", { link: a.getAttribute("href").replace(/^https:\/\/(www\.)?tile-iq\.com/, "") });
      const r = e.target.closest("[data-rate]");
      if (r) rate(Number(r.dataset.i), Number(r.dataset.rate));
      if (e.target.closest("[data-kevin-open]")) return kevinForm();
      const retry = e.target.closest("[data-retry]");
      if (retry) { retry.closest(".tq-note").remove(); send(); }
    });
  }

  function render() {
    const parts = [];
    if (!state.messages.length) {
      parts.push('<div class="tq-msg tq-bot"><p>Hi! I can help with TileIQ and with tiling questions: estimates, materials, pricing, CIS and more. What would you like to know?</p></div>');
      parts.push('<div class="tq-suggest">' + suggestions().map(q => '<button type="button" data-suggest>' + esc(q) + "</button>").join("") + "</div>");
    }
    state.messages.forEach((m, i) => {
      if (m.role === "user") parts.push('<div class="tq-msg tq-user">' + esc(m.content) + "</div>");
      else {
        const r = state.rated[i];
        parts.push('<div class="tq-msg tq-bot">' + md(m.content) +
          '<div class="tq-rate" role="group" aria-label="Was this helpful?">' +
          '<button type="button" data-rate="1" data-i="' + i + '" aria-pressed="' + (r === 1) + '" aria-label="Helpful">👍</button>' +
          '<button type="button" data-rate="-1" data-i="' + i + '" aria-pressed="' + (r === -1) + '" aria-label="Not helpful">👎</button></div></div>');
      }
    });
    el.log.innerHTML = parts.join("");
    if (state.kevin) renderKevin();
    el.log.scrollTop = el.log.scrollHeight;
  }

  // ── Live chat with Kevin ───────────────────────────────────────────────────
  // After "Talk to Kevin", this chat checks for his replies every few seconds while the page is
  // open. If they've gone by the time he replies, the worker emails it instead (support/live.js).
  let kevinTimer = null, kevinOnline = false, kevinNext = null;
  const KEVIN_EVERY_MS = 4000, KEVIN_STOP_MS = 30 * 60 * 1000;
  function renderKevin() {
    const k = state.kevin;
    let box = el.log.querySelector("#tq-kevin-thread");
    const fresh = !box;
    if (fresh) {
      box = document.createElement("div");
      box.id = "tq-kevin-thread";
      box.className = "tq-note tq-kevin-thread";
      box.innerHTML = '<strong>Chat with Kevin</strong><p class="tq-kevin-status"></p><div class="tq-kevin-msgs" aria-live="polite"></div>' +
        (k.ended ? "" : '<form class="tq-kevin-reply"><label class="tq-sr" for="tq-kevin-input">Message Kevin</label><textarea id="tq-kevin-input" rows="2" maxlength="2000" placeholder="Reply to Kevin…"></textarea><button type="submit">Send</button></form>');
      el.log.appendChild(box);
      const f = box.querySelector("form");
      if (f) f.addEventListener("submit", e => { e.preventDefault(); kevinSend(f); });
    }
    box.querySelector(".tq-kevin-status").textContent = k.ended
      ? "This chat has ended. Kevin's replies go to " + k.email + "."
      : kevinOnline ? "🟢 Kevin is online. His reply will show here; if you leave, it's emailed to " + k.email + "."
      : (kevinNext ? "Kevin is next online " + kevinNext + ". " : "Kevin will reply as soon as he can. ") + "If you're still here his reply shows below; if not, it's emailed to " + k.email + ".";
    box.querySelector(".tq-kevin-msgs").innerHTML = (k.msgs || []).map(m =>
      '<div class="tq-km tq-km-' + (m.from === "kevin" ? "kevin" : "you") + '"><b>' + (m.from === "kevin" ? "Kevin" : "You") + "</b> " + esc(m.body).replace(/\n/g, "<br>") + "</div>").join("");
    return box;
  }
  async function kevinPoll() {
    kevinTimer = null;
    const k = state.kevin;
    if (!k || k.ended || Date.now() - (k.at || 0) > KEVIN_STOP_MS) return;
    if (document.visibilityState !== "hidden") {
      try {
        const r = await fetch(API + "handover/thread?t=" + encodeURIComponent(k.t));
        const d = await r.json().catch(() => ({}));
        if (r.status === 401 || r.status === 404) { k.ended = true; save(); if (el.box && !el.box.hidden) { el.log.querySelector("#tq-kevin-thread")?.remove(); renderKevin(); } return; }
        if (r.ok && Array.isArray(d.messages)) {
          const before = (k.msgs || []).filter(m => m.from === "kevin").length;
          k.msgs = d.messages; kevinOnline = !!d.online; if (kevinOnline) kevinNext = null; save();
          const after = k.msgs.filter(m => m.from === "kevin").length;
          if (after > before) {
            k.at = Date.now(); save();
            track("assistant_kevin_reply_seen");
            if (el.box.hidden && launcher) launcher.classList.add("tq-has-reply");
          }
          if (!el.box.hidden) { renderKevin(); if (after > before) el.log.scrollTop = el.log.scrollHeight; }
        }
      } catch (e) {}
    }
    kevinTimer = setTimeout(kevinPoll, KEVIN_EVERY_MS);
  }
  function kevinStart() { if (!kevinTimer) kevinTimer = setTimeout(kevinPoll, 50); }
  async function kevinSend(f) {
    const input = f.querySelector("textarea"), btn = f.querySelector("button");
    const message = input.value.trim();
    if (!message || !state.kevin) return;
    btn.disabled = true;
    try {
      const r = await fetch(API + "handover/send", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ t: state.kevin.t, message }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { note(esc(d.error || "Sorry, that didn't send. Please try again."), true); if (d.ended) { state.kevin.ended = true; save(); render(); } return; }
      input.value = "";
      state.kevin.msgs = (state.kevin.msgs || []).concat({ from: "you", body: message });
      state.kevin.at = Date.now(); save();
      renderKevin(); el.log.scrollTop = el.log.scrollHeight;
      kevinStart();
    } catch (e) {
      note("Couldn't send. Check your connection and try again.", true);
    } finally { btn.disabled = false; }
  }
  async function kevinStatus() {
    try { const d = await (await fetch(SUPPORT_STATUS)).json(); kevinOnline = !!d.online; kevinNext = typeof d.next === "string" ? d.next : null; }
    catch (e) { kevinOnline = false; kevinNext = null; }
    const line = el.box && el.box.querySelector(".tq-kevin-line span");
    if (line) line.textContent = kevinOnline ? "🟢 Kevin is online now: chat with him here."
      : kevinNext ? "Kevin is next online " + kevinNext + ". Leave a message any time." : "Prefer a person? Leave a message and Kevin replies here or by email.";
    if (state.kevin && el.box && !el.box.hidden) renderKevin();
  }

  function note(html, error) {
    const n = document.createElement("div");
    n.className = "tq-note" + (error ? " tq-error" : "");
    n.innerHTML = html;
    el.log.appendChild(n);
    el.log.scrollTop = el.log.scrollHeight;
    return n;
  }
  function typing(on) {
    const t = el.log.querySelector(".tq-typing-msg");
    if (on && !t) { el.log.insertAdjacentHTML("beforeend", '<div class="tq-msg tq-bot tq-typing-msg" aria-label="Thinking"><span class="tq-typing"><i></i><i></i><i></i></span></div>'); el.log.scrollTop = el.log.scrollHeight; }
    if (!on && t) t.remove();
  }
  function setBusy(on) { busy = on; el.send.disabled = on; el.input.setAttribute("aria-busy", String(on)); }

  // ── Turnstile: an invisible check, once per 2 hours ─────────────────────
  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve();
    return new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true; s.onload = ok; s.onerror = fail;
      document.head.appendChild(s);
    });
  }
  function turnstileToken() {
    return new Promise((ok, fail) => {
      tsWaiters.push({ ok, fail });
      if (tsWidget !== null) { try { window.turnstile.reset(tsWidget); } catch (e) {} return; }
      tsWidget = window.turnstile.render(el.ts, {
        sitekey: status.siteKey, appearance: "interaction-only", action: "assistant",
        callback: t => tsWaiters.splice(0).forEach(w => w.ok(t)),
        "error-callback": () => tsWaiters.splice(0).forEach(w => w.fail(new Error("turnstile"))),
        "expired-callback": () => {}
      });
    });
  }
  async function visitorToken() {
    if (state.token && state.exp - Date.now() > 60000) return state.token;
    await loadTurnstile();
    const t = await turnstileToken();
    const r = await fetch(API + "session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ turnstile: t }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.token) throw Object.assign(new Error(d.error || "session"), { friendly: d.error });
    state.token = d.token; state.exp = d.expires; save();
    return d.token;
  }

  // ── Asking ──────────────────────────────────────────────────────────────
  function ask(text, suggested) {
    const q = String(text || "").trim().slice(0, MAX_LEN);
    if (!q || busy) return;
    el.input.value = ""; el.input.style.height = "auto";
    state.messages.push({ role: "user", content: q }); save();
    render();
    track("assistant_question", { suggested: !!suggested, turn: state.messages.filter(m => m.role === "user").length });
    send();
  }

  async function send(retried) {
    setBusy(true); typing(true);
    try {
      const token = await visitorToken();
      const r = await fetch(API + "chat", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Assistant-Visitor": token },
        body: JSON.stringify({ surface: "website", page: location.pathname, messages: state.messages.slice(-10) })
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 && d.needSession && !retried) { state.token = null; save(); typing(false); setBusy(false); return send(true); }
      typing(false);
      if (!r.ok || !d.text) {
        note(md(d.error || "Sorry, something went wrong.") + (d.fallback ? md(d.fallback) : "") +
          (r.status >= 500 && r.status !== 503 ? '<button type="button" data-retry>Try again</button>' : ""), true);
        track("assistant_unavailable", { status: r.status, reason: d.reason || null });
        return;
      }
      state.messages.push({ role: "assistant", content: d.text }); save();
      render();
    } catch (e) {
      typing(false);
      note(esc(e.friendly || (navigator.onLine === false ? "You look to be offline. Check your connection and try again." : "Couldn't reach the assistant. Check your connection and try again.")) +
        '<br><button type="button" data-retry>Try again</button>', true);
    } finally {
      setBusy(false);
      if (!el.box.hidden) el.input.focus();
    }
  }

  // ── Talk to Kevin: email + message (+ this chat only if ticked) into Kevin's support inbox ──
  function kevinForm() {
    if (state.kevin && !state.kevin.ended) { const t = el.log.querySelector("#tq-kevin-input") || renderKevin().querySelector("textarea"); el.log.scrollTop = el.log.scrollHeight; t && t.focus(); return; }
    if (el.log.querySelector(".tq-kevin-form")) { el.log.querySelector(".tq-kevin-form input").focus(); return; }
    track("assistant_talk_to_kevin_opened");
    const hasChat = state.messages.some(m => m.role === "assistant");
    const n = note(
      '<form class="tq-kevin-form" novalidate><strong>Message Kevin</strong>' +
      '<p>Kevin built TileIQ and is a working tiler. ' + (kevinOnline ? 'He\'s online now, so stay here for his reply; if you leave, it\'s emailed to you.' : (kevinNext ? 'He\'s next online ' + esc(kevinNext) + '. ' : '') + 'His reply shows here if you\'re still around, or comes by email, usually the same day.') + '</p>' +
      '<label>Your email<input type="email" name="email" required maxlength="254" autocomplete="email"></label>' +
      '<label>Your name (optional)<input type="text" name="name" maxlength="80" autocomplete="name"></label>' +
      '<label>Message<textarea name="message" rows="3" maxlength="2000" required></textarea></label>' +
      (hasChat ? '<label class="tq-check"><input type="checkbox" name="include"> Include this chat so Kevin can see what you asked</label>' : '') +
      '<p class="tq-kevin-err" role="alert" hidden></p>' +
      '<div class="tq-kevin-btns"><button type="button" data-kevin-cancel>Cancel</button><button type="submit">Send to Kevin</button></div></form>');
    const f = n.querySelector("form"), err = n.querySelector(".tq-kevin-err");
    const fail = t => { err.textContent = t; err.hidden = false; setFormBusy(false); };
    const setFormBusy = on => { f.querySelector('button[type="submit"]').disabled = on; f.querySelector('button[type="submit"]').textContent = on ? "Sending…" : "Send to Kevin"; };
    n.querySelector("[data-kevin-cancel]").addEventListener("click", () => n.remove());
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const email = f.email.value.trim(), message = f.message.value.trim(), include = !!(f.include && f.include.checked);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Please give an email address so Kevin can reply.");
      if (!message) return fail("Please type a message for Kevin.");
      err.hidden = true; setFormBusy(true);
      try {
        const send1 = async () => fetch(API + "handover", { method: "POST",
          headers: { "Content-Type": "application/json", "X-Assistant-Visitor": await visitorToken() },
          body: JSON.stringify({ email, name: f.name.value.trim(), message, page: location.pathname, includeTranscript: include, transcript: include ? state.messages : undefined }) });
        let r = await send1(), d = await r.json().catch(() => ({}));
        if (r.status === 401 && d.needSession) { state.token = null; save(); r = await send1(); d = await r.json().catch(() => ({})); }
        if (!r.ok) return fail(d.error || "Sorry, that didn't send. Please email info@tile-iq.com.");
        track("assistant_talk_to_kevin_sent", { with_chat: include });
        n.remove();
        if (d.thread) {
          state.kevin = { t: d.thread, email, msgs: [{ from: "you", body: message }], at: Date.now() }; save();
          renderKevin(); el.log.scrollTop = el.log.scrollHeight;
          kevinStart();
        } else note("<strong>Sent ✓</strong><p>Thanks. Kevin will reply to " + esc(email) + " by email.</p>");
      } catch (x) {
        fail(x && x.friendly ? x.friendly : "Couldn't send. Check your connection and try again, or email info@tile-iq.com.");
      }
    });
    setTimeout(() => f.email.focus(), 30);
  }

  function rate(i, rating) {
    if (!state.messages[i] || state.rated[i] === rating) return;
    state.rated[i] = rating; save(); render();
    track("assistant_feedback", { rating });
    if (state.token) fetch(API + "feedback", { method: "POST", headers: { "Content-Type": "application/json", "X-Assistant-Visitor": state.token },
      body: JSON.stringify({ rating, page: location.pathname, surface: "website" }) }).catch(() => {});
  }

  function restart() {
    state.messages = []; state.rated = {}; save();
    render(); el.input.focus();
    track("assistant_restarted");
  }
  function open() {
    el.box.hidden = false;
    launcher && launcher.setAttribute("aria-expanded", "true");
    launcher && launcher.classList.remove("tq-has-reply");
    render();
    kevinStatus();
    if (state.kevin && !state.kevin.ended) { state.kevin.at = Math.max(state.kevin.at || 0, Date.now() - 60e3); kevinStart(); }
    setTimeout(() => el.input.focus(), 30);
    track("assistant_opened", { returning: state.messages.length > 0 });
  }
  function close(end) {
    el.box.hidden = true;
    // Ending the chat also ends a chat with Kevin here: any reply he sends now is emailed instead
    if (end) { state.messages = []; state.rated = {}; state.kevin = null; save(); if (kevinTimer) clearTimeout(kevinTimer); kevinTimer = null; }
    if (launcher) { launcher.setAttribute("aria-expanded", "false"); launcher.focus(); }
    track(end ? "assistant_closed" : "assistant_minimised");
  }

  window.tileiqAssistant = {
    start(s, button) { status = s; launcher = button; if (!el.box) build(); open(); },
    toggle() { if (el.box.hidden) open(); else close(false); }
  };
})();
