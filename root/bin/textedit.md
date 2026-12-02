---
name: textedit
desc: edit or view a text file in a window — e.g. textedit about.md
agent: no
alias: gedit
page: false
man: |
  # TEXTEDIT(1)

  ## NAME
  textedit — edit or view a text file in a window

  ## SYNOPSIS
  textedit [file]
  textedit --read-only file

  ## DESCRIPTION
  Opens the file in a desktop editor window. A missing file is created on
  the first save; with no file, save asks for a name. Ctrl+S (or ⌘S) saves,
  save as writes a copy under another name, and a dot in the title marks
  unsaved changes — closing the window then asks before discarding them.

  Markdown documents (.md) can be previewed: headings, lists, quotes, bold,
  italic, code and links are rendered. With --read-only (how the Trash opens
  its items) the text cannot be changed, and Markdown opens on its preview.

  When the file changes elsewhere (a terminal redirection, another editor)
  and the window holds no unsaved edits, it reloads by itself. As guest you
  may write in your home directory only; other places need su.

  ## EXAMPLES
  textedit about.md
  textedit ~/notes.txt
  textedit --read-only /etc/hosts

  ## SEE ALSO
  files, nano, cat
js: |
  // A desktop text editor in its own window: edit and save a file of the shell's
  // filesystem, or preview a Markdown document. Saves go through `ctx.write`, so
  // permissions apply and every other window sees the change.
  const E = ctx.escape;
  const HOME = ctx.cfg.home;

  const readOnly = ctx.args.includes('--read-only');
  const typed = ctx.args.find((a) => a !== '--read-only') || '';

  /** Absolute, normalized form of a typed path (`~`, `.`, `..`, relative). */
  function absolutePath(path) {
    const full = path.startsWith('~')
      ? HOME + path.slice(1)
      : path.startsWith('/')
        ? path
        : `${ctx.cwd() === '/' ? '' : ctx.cwd()}/${path}`;
    const parts = [];
    for (const part of full.split('/')) {
      if (part === '..') parts.pop();
      else if (part && part !== '.') parts.push(part);
    }
    return `/${parts.join('/')}`;
  }

  // Open the file (a missing one is created on the first save).
  let filePath = typed ? absolutePath(typed) : '';
  let saved = '';
  if (filePath) {
    const file = ctx.read(filePath);
    if (file.error && !/No such file/.test(file.error)) {
      ctx.error(`textedit: ${typed}: ${file.error}`);
      return;
    }
    if (file.content !== undefined) {
      saved = file.content;
      // `read` may have resolved an implicit `.md` (`about` -> about.md).
      if (file.name && !filePath.endsWith(file.name)) {
        filePath = `${filePath.slice(0, filePath.lastIndexOf('/'))}/${file.name}`;
      }
    }
  }
  const isMarkdown = () => /\.md$/i.test(filePath);
  const fileName = () => (filePath ? filePath.split('/').pop() : 'Untitled');

  // ---- styles (injected once per page) ----
  if (!document.getElementById('textedit-style')) {
    const style = document.createElement('style');
    style.id = 'textedit-style';
    style.textContent = `
      .te-app { display: flex; flex-direction: column; height: 100%; font-family: var(--font-mono);
        font-size: 13px; color: var(--fg); }
      .te-bar { display: flex; align-items: center; gap: 6px; padding: 6px 8px; flex-wrap: wrap;
        border-bottom: 1px solid var(--border); background: var(--bg-bar); }
      .te-bar button { background: transparent; color: var(--fg); border: 1px solid var(--border);
        border-radius: 6px; padding: 2px 8px; font: inherit; cursor: pointer; }
      .te-bar button:hover:not(:disabled) { border-color: var(--green); color: var(--green); }
      .te-bar button:disabled { opacity: 0.35; cursor: default; }
      .te-bar button[aria-pressed="true"] { border-color: var(--green); color: var(--green); }
      .te-badge { color: var(--amber); font-size: 12px; }
      .te-saveas { display: none; flex: 1; gap: 6px; min-width: 200px; }
      .te-saveas.on { display: flex; }
      .te-saveas input { flex: 1; min-width: 0; background: var(--bg); color: var(--fg-bright);
        border: 1px solid var(--border-bright); border-radius: 6px; padding: 2px 6px; font: inherit; }
      .te-text { flex: 1; min-height: 0; width: 100%; resize: none; border: 0; outline: none;
        padding: 12px 14px; background: var(--bg-elev); color: var(--fg-bright); font: inherit;
        font-size: 14px; line-height: 1.55; tab-size: 2; }
      .te-preview { flex: 1; min-height: 0; overflow-y: auto; padding: 12px 18px; line-height: 1.6; }
      .te-preview h1, .te-preview h2, .te-preview h3 { color: var(--green); margin: 0.8em 0 0.3em;
        font-size: 1.15em; }
      .te-preview h1 { font-size: 1.35em; }
      .te-preview p, .te-preview ul, .te-preview blockquote { margin: 0 0 0.7em; }
      .te-preview ul { padding-left: 1.3em; }
      .te-preview blockquote { border-left: 2px solid var(--border-bright); padding-left: 10px;
        color: var(--dim); }
      .te-preview code { color: var(--cyan); }
      .te-preview a { color: var(--cyan); }
      .te-status { display: flex; justify-content: space-between; gap: 10px; padding: 3px 10px;
        border-top: 1px solid var(--border); color: var(--dim); font-size: 12px;
        background: var(--bg-bar); }
      .te-status .err { color: #ff6b6b; }
    `;
    document.head.appendChild(style);
  }

  // ---- window & layout ----
  let unsubscribe = () => {};
  const app = ctx.window({
    title: 'TextEdit',
    className: 'textedit-win',
    width: 680,
    height: 480,
    // Like any editor: closing with unsaved changes asks first.
    beforeClose: () => !isDirty() || window.confirm(`Discard the changes to “${fileName()}”?`),
    onClose: () => unsubscribe(),
  });
  app.body.innerHTML = `
    <div class="te-app">
      <div class="te-bar">
        <button type="button" data-act="save" title="Save (Ctrl+S)">💾 save</button>
        <button type="button" data-act="saveas" title="Save under another name">save as…</button>
        <button type="button" data-act="preview" aria-pressed="false" title="Preview the Markdown">👁 preview</button>
        <form class="te-saveas">
          <input type="text" aria-label="File name" spellcheck="false" autocomplete="off" />
          <button type="submit">ok</button>
          <button type="button" data-act="cancel">cancel</button>
        </form>
        <span class="te-badge"></span>
      </div>
      <textarea class="te-text" spellcheck="false" aria-label="Text"></textarea>
      <div class="te-preview" hidden></div>
      <div class="te-status" role="status"><span class="te-msg"></span><span class="te-count"></span></div>
    </div>`;
  const $ = (selector) => app.body.querySelector(selector);
  const text = $('.te-text');
  const preview = $('.te-preview');
  const saveAsForm = $('.te-saveas');
  const saveAsInput = saveAsForm.querySelector('input');
  const msg = $('.te-msg');
  const count = $('.te-count');
  const button = (act) => $(`[data-act="${act}"]`);

  text.value = saved;
  text.readOnly = readOnly;

  const isDirty = () => !readOnly && text.value !== saved;

  const say = (message, isError = false) => {
    msg.textContent = message;
    msg.classList.toggle('err', isError);
  };

  function refresh() {
    const dirty = isDirty();
    app.setTitle(`${dirty ? '• ' : ''}${fileName()} — TextEdit`);
    $('.te-badge').textContent = readOnly ? 'read-only' : '';
    button('save').disabled = readOnly || (!dirty && Boolean(filePath));
    button('saveas').hidden = readOnly;
    button('preview').hidden = !isMarkdown();
    const lines = text.value ? text.value.split('\n').length : 0;
    const words = (text.value.match(/\S+/g) || []).length;
    count.textContent = `${lines} line${lines === 1 ? '' : 's'} · ${words} word${words === 1 ? '' : 's'}`;
  }

  // ---- Markdown preview (headings, lists, quotes, bold, italic, code, links) ----
  function inlineMd(line) {
    return E(line)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(
        /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener">$1</a>',
      );
  }
  function renderMarkdown(source) {
    const html = [];
    let list = false;
    for (const line of source.split('\n')) {
      const heading = line.match(/^(#{1,3})\s+(.*)$/);
      const bullet = line.match(/^\s*[-*]\s+(.*)$/);
      if (!bullet && list) {
        html.push('</ul>');
        list = false;
      }
      if (heading)
        html.push(`<h${heading[1].length}>${inlineMd(heading[2])}</h${heading[1].length}>`);
      else if (bullet) {
        if (!list) html.push('<ul>');
        list = true;
        html.push(`<li>${inlineMd(bullet[1])}</li>`);
      } else if (line.startsWith('> '))
        html.push(`<blockquote>${inlineMd(line.slice(2))}</blockquote>`);
      else if (line.trim()) html.push(`<p>${inlineMd(line)}</p>`);
    }
    if (list) html.push('</ul>');
    return html.join('');
  }

  function setPreview(on) {
    button('preview').setAttribute('aria-pressed', String(on));
    preview.hidden = !on;
    text.hidden = on;
    if (on) preview.innerHTML = renderMarkdown(text.value);
    else text.focus();
  }

  // ---- saving ----
  function saveTo(path) {
    const failed = ctx.write(path, text.value);
    if (failed) {
      say(`cannot save: ${failed}`, true);
      return false;
    }
    filePath = path;
    saved = text.value;
    say(`saved ${filePath}`);
    refresh();
    return true;
  }

  function askName() {
    saveAsForm.classList.add('on');
    saveAsInput.value = filePath || `${ctx.cwd() === '/' ? '' : ctx.cwd()}/untitled.txt`;
    saveAsInput.focus();
    saveAsInput.select();
  }

  function save() {
    if (readOnly) return;
    if (filePath) saveTo(filePath);
    else askName();
  }

  saveAsForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = saveAsInput.value.trim();
    if (!name) return;
    if (saveTo(absolutePath(name))) saveAsForm.classList.remove('on');
  });

  app.body.querySelector('.te-bar').addEventListener('click', (event) => {
    const act = event.target.closest('button')?.dataset.act;
    if (act === 'save') save();
    else if (act === 'saveas') askName();
    else if (act === 'cancel') saveAsForm.classList.remove('on');
    else if (act === 'preview') setPreview(preview.hidden);
  });

  text.addEventListener('input', refresh);
  app.win.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      save();
    }
    if (event.key === 'Escape') saveAsForm.classList.remove('on');
  });

  // Changed elsewhere (a terminal `>`, another editor): reload when we hold no edits.
  unsubscribe = ctx.onFsChange(() => {
    if (!filePath || isDirty()) return;
    const file = ctx.read(filePath);
    if (file.content !== undefined && file.content !== saved) {
      saved = file.content;
      text.value = saved;
      if (!preview.hidden) preview.innerHTML = renderMarkdown(saved);
      say('reloaded: the file changed on disk');
      refresh();
    }
  });

  say(
    readOnly
      ? 'opened read-only'
      : filePath && !saved
        ? `new file: ${filePath}`
        : filePath || 'new document',
  );
  refresh();
  // Markdown documents open on their rendered view when only being looked at.
  if (isMarkdown() && readOnly) setPreview(true);
  else text.focus();
---
