---
name: assistant
desc: chat with a local AI in a window — e.g. assistant "what is a JWT?"
agent: no
alias: ai
page: false
man: |
  # ASSISTANT(1)

  ## NAME
  assistant — chat with a local AI in a window

  ## SYNOPSIS
  assistant [question]

  ## DESCRIPTION
  Opens a chat window: type a message, the answer streams in as it is
  written. The model runs entirely in your browser (WebLLM, WebGPU) — the
  conversation never leaves your device. The first message asks before
  downloading the model (about 1 GB, kept in the browser's cache); a model
  already loaded by llm, miaougpt or denree is reused as is.

  Enter sends, Shift+Enter starts a new line; while an answer streams the
  send button stops it. New chat forgets the conversation. The assistant
  knows the site's documents (about, faq, projects), so it can answer
  questions about its owner. A question given on the command line is asked
  at once.

  For a chat inside the terminal use miaougpt; for an agent that runs the
  shell's commands, denree.

  ## EXAMPLES
  assistant
  assistant "what is a JWT?"

  ## SEE ALSO
  miaougpt, denree, llm
js: |
  // A chat window on top of the central LLM module (ctx.llm): the graphical
  // counterpart of miaougpt. The model runs in the browser (WebLLM / WebGPU);
  // loading, consent and token counting stay in src/lib/llm.ts — this command
  // only draws the conversation and asks for the download inside its window.
  const E = ctx.escape;
  const profile = ctx.cfg.profile || {};
  const ownerName = profile.name || 'the site owner';

  // Default chat model (proposed when nothing is already loaded).
  const DEFAULT = { base: 'Qwen2.5-1.5B-Instruct', label: 'Qwen2.5 1.5B', gb: 1.0 };
  // Small local models have a 2k–4k token window: keep the grounding text and
  // the remembered turns short.
  const MAX_EXCHANGES = 4;
  const MAX_CONTEXT_CHARS = 2600;

  /** What the assistant knows about the site: the home documents, trimmed. */
  function siteKnowledge() {
    const parts = [];
    for (const name of ['about.md', 'faq.md', 'projects.md']) {
      const file = ctx.read(`${ctx.cfg.home}/${name}`);
      if (file.content) parts.push(file.content.trim());
    }
    return parts.join('\n\n').slice(0, MAX_CONTEXT_CHARS);
  }

  const SYSTEM = {
    role: 'system',
    content:
      `You are the assistant of ${ownerName}'s personal website, an interactive ` +
      "desktop with a terminal. You run entirely in the visitor's browser, with " +
      "no server. Answer helpfully and concisely, in the visitor's language. " +
      `Use the notes below for questions about ${ownerName} or the site, and say ` +
      'so when you do not know.\n\n--- Notes ---\n' +
      siteKnowledge(),
  };

  // ---- styles (injected once per page) ----
  if (!document.getElementById('assistant-style')) {
    const style = document.createElement('style');
    style.id = 'assistant-style';
    style.textContent = `
      .as-app { display: flex; flex-direction: column; height: 100%; color: #e8eaed; background: #17181c;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 14px; }
      .as-head { display: flex; align-items: center; gap: 8px; padding: 7px 12px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08); font-size: 12px; color: #9aa0a6; }
      .as-model { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .as-head button { background: transparent; color: #e8eaed; border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 7px; padding: 3px 10px; font: inherit; cursor: pointer; }
      .as-head button:hover { background: rgba(255, 255, 255, 0.08); }
      .as-log { flex: 1; min-height: 0; overflow-y: auto; padding: 16px 14px; display: flex;
        flex-direction: column; gap: 12px; }
      .as-msg { max-width: 86%; padding: 9px 13px; border-radius: 16px; line-height: 1.5;
        overflow-wrap: anywhere; }
      .as-msg.user { align-self: flex-end; background: #2f6fed; color: #fff; border-bottom-right-radius: 5px;
        white-space: pre-wrap; }
      .as-msg.bot { align-self: flex-start; background: #26282e; border-bottom-left-radius: 5px; }
      .as-msg.err { align-self: flex-start; background: rgba(255, 107, 107, 0.12); color: #ff9c9c; }
      .as-msg p { margin: 0 0 0.6em; } .as-msg p:last-child, .as-msg ul:last-child { margin-bottom: 0; }
      .as-msg ul { margin: 0 0 0.6em; padding-left: 1.3em; }
      .as-msg pre { margin: 0 0 0.6em; padding: 9px 11px; border-radius: 9px; background: #0f1013;
        overflow-x: auto; font-family: var(--font-mono); font-size: 12.5px; }
      .as-msg code { font-family: var(--font-mono); font-size: 0.92em; background: rgba(255, 255, 255, 0.1);
        padding: 0 4px; border-radius: 4px; }
      .as-msg pre code { background: transparent; padding: 0; }
      .as-msg a { color: #8ab4ff; }
      .as-cursor::after { content: '▍'; opacity: 0.7; animation: as-blink 1s steps(2) infinite; }
      @keyframes as-blink { 50% { opacity: 0; } }
      .as-welcome { margin: auto; text-align: center; max-width: 430px; color: #9aa0a6; }
      .as-welcome h2 { margin: 0 0 6px; font-size: 21px; font-weight: 600; color: #e8eaed; }
      .as-chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 16px; }
      .as-chips button, .as-card button { background: transparent; color: #e8eaed; font: inherit;
        border: 1px solid rgba(255, 255, 255, 0.16); border-radius: 999px; padding: 6px 13px; cursor: pointer; }
      .as-chips button:hover, .as-card button:hover { background: rgba(255, 255, 255, 0.08); }
      .as-card { align-self: center; max-width: 430px; padding: 13px 15px; border-radius: 14px;
        border: 1px solid rgba(255, 255, 255, 0.14); background: #1f2126; text-align: center; }
      .as-card p { margin: 0 0 10px; }
      .as-card .as-primary { background: #2f6fed; border-color: #2f6fed; margin-right: 6px; }
      .as-bar { height: 6px; border-radius: 3px; background: rgba(255, 255, 255, 0.12); overflow: hidden; }
      .as-bar span { display: block; height: 100%; width: 0; background: #2f6fed; transition: width 0.2s; }
      .as-note { margin-top: 7px; font-size: 12px; color: #9aa0a6; }
      .as-form { display: flex; align-items: flex-end; gap: 8px; margin: 0 12px 12px; padding: 7px 7px 7px 14px;
        border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 22px; background: #212329; }
      .as-form:focus-within { border-color: rgba(255, 255, 255, 0.3); }
      .as-form textarea { flex: 1; min-width: 0; max-height: 130px; resize: none; border: 0; outline: none;
        background: transparent; color: inherit; font: inherit; line-height: 1.45; padding: 5px 0; }
      .as-send { flex: none; width: 32px; height: 32px; border: 0; border-radius: 50%; background: #e8eaed;
        color: #17181c; font-size: 15px; font-weight: 700; cursor: pointer; }
      .as-send:disabled { opacity: 0.35; cursor: default; }
      .as-foot { margin: -6px 0 8px; text-align: center; font-size: 11px; color: #7d838a; }
      @media (prefers-reduced-motion: reduce) { .as-cursor::after { animation: none; } }
    `;
    document.head.appendChild(style);
  }

  // ---- window & layout ----
  let controller = null; // AbortController of the answer being generated
  const app = ctx.window({
    title: 'Assistant',
    className: 'assistant-win',
    width: 560,
    height: 540,
    onClose: () => controller?.abort(),
  });
  app.body.innerHTML = `
    <div class="as-app">
      <div class="as-head">
        <span class="as-model"></span>
        <button type="button" data-act="new">New chat</button>
      </div>
      <div class="as-log" role="log" aria-live="polite"></div>
      <form class="as-form">
        <textarea rows="1" placeholder="Ask anything…" aria-label="Message"></textarea>
        <button type="submit" class="as-send" aria-label="Send">↑</button>
      </form>
      <div class="as-foot">Runs locally in your browser — answers can be wrong.</div>
    </div>`;
  const $ = (selector) => app.body.querySelector(selector);
  const log = $('.as-log');
  const form = $('.as-form');
  const input = form.querySelector('textarea');
  const send = $('.as-send');
  const modelLabel = $('.as-model');

  // Completed exchanges only ({ user, assistant }): a failed or interrupted
  // generation is never recorded, so it cannot poison the next requests.
  let exchanges = [];
  let session = null;
  let busy = false;

  const toBottom = () => {
    log.scrollTop = log.scrollHeight;
  };
  const showModel = () => {
    const state = ctx.llm.state();
    const label = (session && session.label) || (state && state.label);
    modelLabel.textContent = label ? `Model: ${label} · on this device` : 'No model loaded yet';
  };

  // ---- rendering: light Markdown (code blocks, lists, bold, italic, links) ----
  function inlineMd(text) {
    return E(text)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>')
      .replace(
        /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener">$1</a>',
      );
  }
  function renderMarkdown(source) {
    const html = [];
    let paragraph = [];
    let list = false;
    let code = null; // lines of the open fenced block
    const flush = () => {
      if (paragraph.length) html.push(`<p>${paragraph.map(inlineMd).join('<br>')}</p>`);
      paragraph = [];
      if (list) html.push('</ul>');
      list = false;
    };
    for (const line of source.split('\n')) {
      if (line.trimStart().startsWith('```')) {
        if (code) {
          html.push(`<pre><code>${E(code.join('\n'))}</code></pre>`);
          code = null;
        } else {
          flush();
          code = [];
        }
        continue;
      }
      if (code) {
        code.push(line);
        continue;
      }
      const bullet = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/);
      if (bullet) {
        if (!list) {
          flush();
          html.push('<ul>');
          list = true;
        }
        html.push(`<li>${inlineMd(bullet[1])}</li>`);
      } else if (!line.trim()) flush();
      else {
        if (list) flush();
        paragraph.push(line.replace(/^#{1,6}\s+/, ''));
      }
    }
    // An answer still streaming may stop inside a code block: show what there is.
    if (code) html.push(`<pre><code>${E(code.join('\n'))}</code></pre>`);
    flush();
    return html.join('');
  }

  function addMessage(kind, text) {
    const bubble = document.createElement('div');
    bubble.className = `as-msg ${kind}`;
    if (kind === 'bot') bubble.innerHTML = renderMarkdown(text);
    else bubble.textContent = text;
    log.appendChild(bubble);
    toBottom();
    return bubble;
  }

  function showWelcome() {
    log.innerHTML = '';
    const welcome = document.createElement('div');
    welcome.className = 'as-welcome';
    welcome.innerHTML = `<h2>How can I help?</h2>
      <div>A private AI assistant: the model is downloaded once, then runs on your device.</div>
      <div class="as-chips"></div>`;
    const suggestions = [
      `Who is ${ownerName}?`,
      'What can I do on this site?',
      'Explain what a JWT is',
    ];
    for (const suggestion of suggestions) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = suggestion;
      chip.addEventListener('click', () => ask(suggestion));
      welcome.querySelector('.as-chips').appendChild(chip);
    }
    log.appendChild(welcome);
  }

  // ---- model: consent and download, inside the window ----
  /** Asks before downloading the model; resolves true when the visitor accepts. */
  function confirmDownload(info) {
    return new Promise((resolve) => {
      const card = document.createElement('div');
      card.className = 'as-card';
      const size = info.gb != null ? ` (about ${info.gb} GB, kept in your browser's cache)` : '';
      card.innerHTML = `<p>To answer, the assistant needs to download the <strong>${E(info.label)}</strong> model${E(size)}.</p>
        <button type="button" class="as-primary">Download</button><button type="button">Not now</button>`;
      const [accept, decline] = card.querySelectorAll('button');
      const done = (answer) => {
        card.remove();
        resolve(answer);
      };
      accept.addEventListener('click', () => done(true));
      decline.addEventListener('click', () => done(false));
      log.appendChild(card);
      toBottom();
      accept.focus();
    });
  }

  /** Makes sure a model is loaded (reusing the one already in memory). */
  async function ensureSession() {
    if (session) return session;
    const state = ctx.llm.state();
    if (state && state.modelId) {
      session = { modelId: state.modelId, label: state.label };
      return session;
    }
    let progress = null;
    try {
      session = await ctx.llm.ensure({
        base: DEFAULT.base,
        label: DEFAULT.label,
        gb: DEFAULT.gb,
        reason: 'chat with the assistant',
        confirm: confirmDownload,
        onProgress: (report) => {
          if (!progress) {
            progress = document.createElement('div');
            progress.className = 'as-card';
            progress.innerHTML =
              '<p>Loading the model…</p><div class="as-bar"><span></span></div><div class="as-note"></div>';
            log.appendChild(progress);
          }
          const percent = Math.round((report.progress || 0) * 100);
          progress.querySelector('span').style.width = `${percent}%`;
          progress.querySelector('.as-note').textContent =
            `${percent}% — ${(report.text || '').slice(0, 80)}`;
          toBottom();
        },
      });
    } finally {
      progress?.remove();
    }
    return session;
  }

  // ---- conversation ----
  function setBusy(value) {
    busy = value;
    send.textContent = value ? '■' : '↑';
    send.setAttribute('aria-label', value ? 'Stop' : 'Send');
    send.disabled = !value && !input.value.trim();
  }

  async function ask(question) {
    if (busy || !question.trim()) return;
    log.querySelector('.as-welcome')?.remove();
    addMessage('user', question);
    input.value = '';
    input.style.height = 'auto';
    setBusy(true);
    let bubble = null;
    try {
      const ready = await ensureSession();
      if (!ready) {
        addMessage('err', 'No model loaded — the assistant cannot answer without it.');
        return;
      }
      showModel();
      const messages = [SYSTEM];
      for (const exchange of exchanges.slice(-MAX_EXCHANGES)) {
        messages.push({ role: 'user', content: exchange.user });
        messages.push({ role: 'assistant', content: exchange.assistant });
      }
      messages.push({ role: 'user', content: question });

      bubble = addMessage('bot', '');
      bubble.classList.add('as-cursor');
      controller = new AbortController();
      const result = await ctx.llm.chat({
        messages,
        maxTokens: 700,
        signal: controller.signal,
        onToken: (_delta, full) => {
          // Follow the answer only while the reader is at the bottom.
          const pinned = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
          bubble.innerHTML = renderMarkdown(full);
          if (pinned) toBottom();
        },
      });
      const answer = (result && result.content) || '';
      bubble.innerHTML = renderMarkdown(answer || '…');
      if (answer.trim()) exchanges.push({ user: question, assistant: answer });
    } catch (error) {
      const aborted = controller && controller.signal.aborted;
      if (aborted) {
        if (bubble && !bubble.textContent.trim()) bubble.remove();
      } else {
        bubble?.remove();
        const reason = (error && (error.message || error.name)) || String(error);
        addMessage(
          'err',
          `${reason} — the assistant needs WebGPU (Chrome/Edge ≥ 113 or Safari 18+).`,
        );
      }
    } finally {
      bubble?.classList.remove('as-cursor');
      controller = null;
      setBusy(false);
      if (app.win.isConnected) input.focus();
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy) {
      // The send button is the stop button while an answer streams.
      controller?.abort();
      ctx.llm.interrupt();
    } else ask(input.value);
  });
  input.addEventListener('keydown', (event) => {
    // Keep the keys in the chat (the terminal behind listens to the page too).
    event.stopPropagation();
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (!busy) ask(input.value);
    }
  });
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 130)}px`;
    if (!busy) send.disabled = !input.value.trim();
  });
  $('[data-act="new"]').addEventListener('click', () => {
    controller?.abort();
    exchanges = [];
    showWelcome();
    input.focus();
  });

  showModel();
  showWelcome();
  setBusy(false);
  // A question passed on the command line starts the conversation.
  if (ctx.args.length) ask(ctx.args.join(' '));
  else input.focus();
---
