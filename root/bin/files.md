---
name: files
desc: file manager window with a trash — e.g. files /etc
agent: no
alias: explorer
page: false
man: |
  # FILES(1)

  ## NAME
  files — browse the filesystem in a window, with a trash

  ## SYNOPSIS
  files [directory]
  files trash

  ## DESCRIPTION
  Opens the file manager, a desktop window over the shell's filesystem: a
  sidebar of places (Home, Root, /bin, /etc, Trash), a clickable path, and the
  folder's content as icons. Click to select, double-click (or Enter) to open:
  a folder opens in place, a file opens in textedit. The toolbar creates
  folders and text files and toggles hidden files. A right-click opens a
  menu on the item (open, rename, duplicate, move to trash) or on the
  folder's background (new folder, new file, hidden files); F2 renames the
  selected item.

  Deleting from the file manager (the trash button, or the Delete key) moves
  the item to the Trash instead of erasing it. `files trash` (or the dock's
  trash) lists what was deleted, with its original folder: restore puts an
  item back where it was, delete erases it for good, empty trash erases
  everything. The rm command, as on a real system, deletes at once and never
  goes through the Trash.

  The Trash follows the freedesktop.org layout, in
  ~/.local/share/Trash: files/ holds the items and info/ one .trashinfo file
  per item (original path and deletion date), so ls and cat can look inside.

  The window updates live: a file created in any terminal shows up at once.
  As guest you may change your home directory only; other places need su.

  ## EXAMPLES
  files
  files /etc
  files trash

  ## SEE ALSO
  textedit, ls, rm, su
js: |
  // The desktop file manager: a window browsing the shell's filesystem, with a
  // freedesktop.org-style trash. Everything goes through the ctx filesystem API,
  // so permissions, persistence and the other windows stay in sync.
  const E = ctx.escape;
  const HOME = ctx.cfg.home;
  // The trash follows the freedesktop.org spec, so it is a plain directory any
  // shell command can inspect: `files/` holds the items, `info/` one
  // `<name>.trashinfo` per item with its original path and deletion date.
  const TRASH = `${HOME}/.local/share/Trash`;
  const TRASH_FILES = `${TRASH}/files`;
  const TRASH_INFO = `${TRASH}/info`;
  const TRASH_VIEW = 'trash:///';

  const joinPath = (dir, name) => (dir === '/' ? `/${name}` : `${dir}/${name}`);
  const parentOf = (path) => path.slice(0, path.lastIndexOf('/')) || '/';
  const baseName = (path) => path.split('/').pop() || '/';
  /** Absolute, normalized form of a typed path (`~`, `.`, `..`, relative). */
  function absolutePath(typed) {
    const full = typed.startsWith('~')
      ? HOME + typed.slice(1)
      : typed.startsWith('/')
        ? typed
        : joinPath(ctx.cwd(), typed);
    const parts = [];
    for (const part of full.split('/')) {
      if (part === '..') parts.pop();
      else if (part && part !== '.') parts.push(part);
    }
    return `/${parts.join('/')}`;
  }
  const prettyPath = (path) =>
    path === HOME ? '~' : path.startsWith(`${HOME}/`) ? `~${path.slice(HOME.length)}` : path;

  // Resolve the starting currentPath: `files trash`, a directory, or a file's folder.
  const arg = ctx.args[0] || '';
  let start = HOME;
  if (arg === 'trash' || arg === TRASH_VIEW) start = TRASH_VIEW;
  else if (arg) {
    const absolute = absolutePath(arg);
    const listing = ctx.list(absolute);
    if (listing.error) {
      ctx.error(`files: ${listing.error}`);
      return;
    }
    // A file opens its folder.
    start = typeOf(absolute) === 'file' ? parentOf(absolute) : absolute;
  }

  // ---- styles (injected once per page) ----
  if (!document.getElementById('files-style')) {
    const style = document.createElement('style');
    style.id = 'files-style';
    style.textContent = `
      .files-app { display: flex; flex-direction: column; height: 100%; font-family: var(--font-mono);
        font-size: 13px; color: var(--fg); }
      .files-bar { display: flex; align-items: center; gap: 6px; padding: 6px 8px;
        border-bottom: 1px solid var(--border); background: var(--bg-bar); flex-wrap: wrap; }
      .files-bar button { background: transparent; color: var(--fg); border: 1px solid var(--border);
        border-radius: 6px; padding: 2px 8px; font: inherit; cursor: pointer; }
      .files-bar button:hover:not(:disabled) { border-color: var(--green); color: var(--green); }
      .files-bar button:disabled { opacity: 0.35; cursor: default; }
      .files-crumbs { flex: 1; min-width: 120px; display: flex; flex-wrap: wrap; gap: 2px;
        color: var(--dim); overflow: hidden; }
      .files-crumbs button { border: 0; padding: 0 3px; color: var(--cyan); }
      .files-main { flex: 1; min-height: 0; display: flex; }
      .files-side { width: 130px; flex: none; padding: 8px 6px; border-right: 1px solid var(--border);
        display: flex; flex-direction: column; gap: 2px; overflow-y: auto; }
      .files-side button { display: flex; align-items: center; gap: 7px; text-align: left; background: transparent; color: var(--fg); border: 0;
        border-radius: 6px; padding: 4px 8px; font: inherit; cursor: pointer; white-space: nowrap; }
      .files-side button:hover { background: var(--bg-bar); }
      .files-side button.on { background: var(--border); color: var(--fg-bright); }
      .files-grid { flex: 1; min-width: 0; overflow-y: auto; padding: 10px; display: grid;
        grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 6px; align-content: start; }
      .files-item { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 4px;
        border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--fg);
        font: inherit; cursor: pointer; text-align: center; }
      .files-item:hover { background: var(--bg-bar); }
      .files-item.sel { border-color: var(--green); background: var(--border); color: var(--fg-bright); }
      .files-item:focus-visible { outline: 1px solid var(--cyan); }
      .files-icon { width: 34px; height: 34px; color: var(--cyan); }
      .files-icon svg { width: 100%; height: 100%; display: block; }
      .files-side svg { width: 15px; height: 15px; flex: none; }
      .files-item .files-icon.dir { color: var(--green); }
      .files-name { word-break: break-all; font-size: 12px; }
      .files-meta { font-size: 10px; color: var(--dim); word-break: break-all; }
      .files-empty { grid-column: 1 / -1; color: var(--dim); text-align: center; padding: 30px 0; }
      .files-status { padding: 3px 10px; border-top: 1px solid var(--border); color: var(--dim);
        font-size: 12px; background: var(--bg-bar); white-space: nowrap; overflow: hidden;
        text-overflow: ellipsis; }
      .files-status.err { color: #ff6b6b; }
      .files-app { position: relative; }
      .files-rename { width: 100%; min-width: 0; background: var(--bg); color: var(--fg-bright);
        border: 1px solid var(--green); border-radius: 4px; padding: 1px 3px; font: inherit;
        font-size: 12px; text-align: center; outline: none; }
      .files-menu { position: absolute; z-index: 5; min-width: 170px; padding: 4px; display: flex;
        flex-direction: column; border: 1px solid var(--border-bright); border-radius: 8px;
        background: var(--bg-elev); box-shadow: 0 14px 32px -10px rgba(0, 0, 0, 0.8); }
      .files-menu[hidden] { display: none; }
      .files-menu button { text-align: left; background: transparent; color: var(--fg); border: 0;
        border-radius: 5px; padding: 3px 10px; font: inherit; cursor: pointer; }
      .files-menu button:hover, .files-menu button:focus-visible { background: var(--green);
        color: var(--bg); outline: none; }
      .files-menu hr { margin: 4px 6px; border: 0; border-top: 1px solid var(--border); }
      @media (max-width: 560px) { .files-side { display: none; } }
    `;
    document.head.appendChild(style);
  }

  // ---- window & layout ----
  let unsubscribe = () => {};
  const app = ctx.window({
    title: 'Files',
    className: 'files-win',
    width: 720,
    height: 460,
    onClose: () => unsubscribe(),
  });
  app.body.innerHTML = `
    <div class="files-app">
      <div class="files-bar">
        <button type="button" data-act="back" aria-label="Back" title="Back">◀</button>
        <button type="button" data-act="up" aria-label="Parent folder" title="Parent folder">▲</button>
        <div class="files-crumbs" aria-label="Location"></div>
        <button type="button" data-act="mkdir" title="New folder">+ folder</button>
        <button type="button" data-act="touch" title="New text file">+ file</button>
        <button type="button" data-act="hidden" title="Show hidden files" aria-pressed="false">.*</button>
        <button type="button" data-act="trash" title="Move to Trash (Delete)">to trash</button>
        <button type="button" data-act="restore" title="Put back where it was">↩ restore</button>
        <button type="button" data-act="purge" title="Delete forever">✕ delete</button>
        <button type="button" data-act="empty" title="Empty the Trash">empty trash</button>
      </div>
      <div class="files-main">
        <nav class="files-side" aria-label="Places"></nav>
        <div class="files-grid" role="listbox" aria-label="Files"></div>
      </div>
      <div class="files-status" role="status"></div>
    </div>`;
  const $ = (selector) => app.body.querySelector(selector);
  const crumbs = $('.files-crumbs');
  const side = $('.files-side');
  const grid = $('.files-grid');
  const statusBar = $('.files-status');
  const button = (act) => $(`[data-act="${act}"]`);

  let currentPath = start;
  let selected = '';
  let showHidden = false;
  const backStack = [];
  // The last action's outcome stays in the status bar until the next
  // navigation or selection (live redraws must not wipe it).
  let message = null;

  const showStatus = (text, isError) => {
    statusBar.textContent = text;
    statusBar.classList.toggle('err', isError);
  };
  const say = (text, isError = false) => {
    message = { text, isError };
    showStatus(text, isError);
  };

  // ---- filesystem helpers ----
  function exists(path) {
    return !ctx.list(path).error;
  }
  /** 'dir', 'file' or '' — read from the parent's listing (`ctx.list` of a file lists the file). */
  function typeOf(path) {
    if (path === '/') return 'dir';
    const entry = (ctx.list(parentOf(path)).entries || []).find((e) => e.name === baseName(path));
    return entry ? entry.type : '';
  }

  /** Copies a file or a whole directory tree; returns an error or null. */
  function copyTree(from, to) {
    if (typeOf(from) === 'dir') {
      const made = ctx.mkdir(to, true);
      if (made) return made;
      for (const entry of ctx.list(from).entries) {
        const failed = copyTree(joinPath(from, entry.name), joinPath(to, entry.name));
        if (failed) return failed;
      }
      return null;
    }
    const file = ctx.read(from);
    if (file.error) return file.error;
    return ctx.write(to, file.content);
  }

  /** A name not yet used in `dir`: `notes.txt`, then `notes (2).txt`… */
  function freeName(dir, name) {
    if (!exists(joinPath(dir, name))) return name;
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    for (let n = 2; ; n++) {
      const candidate = `${stem} (${n})${ext}`;
      if (!exists(joinPath(dir, candidate))) return candidate;
    }
  }

  /** Moves `path` to the trash; returns an error or null. */
  function moveToTrash(path) {
    if (path === TRASH || path.startsWith(`${TRASH}/`)) return 'already in the Trash';
    // A folder holding the trash (e.g. ~/.local) can't be copied into it.
    if (TRASH.startsWith(`${path}/`)) return 'it contains the Trash';
    const dirError = ctx.mkdir(TRASH_FILES, true) || ctx.mkdir(TRASH_INFO, true);
    if (dirError) return dirError;
    const name = freeName(TRASH_FILES, baseName(path));
    const copied = copyTree(path, joinPath(TRASH_FILES, name));
    if (copied) {
      ctx.rm(joinPath(TRASH_FILES, name), true, true);
      return copied;
    }
    // Remove the original last: when that is refused (a system file), undo the copy.
    const removed = ctx.rm(path, true);
    if (removed) {
      ctx.rm(joinPath(TRASH_FILES, name), true, true);
      return removed;
    }
    // DeletionDate is local time without a zone, per the freedesktop.org spec.
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    const info = `[Trash Info]\nPath=${path}\nDeletionDate=${local.toISOString().slice(0, 19)}\n`;
    ctx.write(joinPath(TRASH_INFO, `${name}.trashinfo`), info);
    return null;
  }

  /** Reads an item's `.trashinfo`: its original path and deletion date. */
  function trashInfo(name) {
    const file = ctx.read(joinPath(TRASH_INFO, `${name}.trashinfo`));
    const text = file.content || '';
    const field = (key) => (text.match(new RegExp(`^${key}=(.*)$`, 'm')) || [])[1] || '';
    return { path: field('Path'), date: field('DeletionDate').replace('T', ' ') };
  }

  /** Puts a trashed item back where it was; returns an error or null. */
  function restore(name) {
    const { path } = trashInfo(name);
    const target = path || joinPath(HOME, name);
    if (exists(target)) return `${prettyPath(target)} already exists`;
    const parentError = ctx.mkdir(parentOf(target), true);
    if (parentError && !exists(parentOf(target))) return parentError;
    const copied = copyTree(joinPath(TRASH_FILES, name), target);
    if (copied) return copied;
    purge(name);
    return null;
  }

  /** Deletes a trashed item for good. */
  function purge(name) {
    ctx.rm(joinPath(TRASH_FILES, name), true, true);
    ctx.rm(joinPath(TRASH_INFO, `${name}.trashinfo`), false, true);
  }

  // ---- rendering ----
  // Line icons (Lucide shapes, inline SVG): crisp at any size, colored by the
  // theme, and independent of the visitor's emoji font.
  const svg = (paths) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  const ICONS = {
    folder: svg(
      '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    ),
    text: svg(
      '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    ),
    file: svg(
      '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
    ),
    program: svg(
      '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="m7 11 2-2-2-2"/><path d="M11 13h4"/>',
    ),
    home: svg(
      '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    ),
    disk: svg(
      '<line x1="22" x2="2" y1="12" y2="12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><line x1="6" x2="6.01" y1="16" y2="16"/>',
    ),
    trash: svg(
      '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    ),
  };
  const iconFor = (entry) => {
    if (entry.type === 'dir') return ICONS.folder;
    if (currentPath === '/bin') return ICONS.program;
    if (/\.(md|txt|log|conf)$/i.test(entry.name)) return ICONS.text;
    return ICONS.file;
  };
  const sizeLabel = (entry) =>
    entry.type === 'dir'
      ? 'folder'
      : entry.size < 1024
        ? `${entry.size} B`
        : `${(entry.size / 1024).toFixed(1)} KB`;

  const PLACES = [
    { label: 'Home', icon: 'home', path: HOME },
    { label: 'Root', icon: 'disk', path: '/' },
    { label: '/bin', icon: 'program', path: '/bin' },
    { label: '/etc', icon: 'folder', path: '/etc' },
    { label: 'Trash', icon: 'trash', path: TRASH_VIEW },
  ];

  function renderSide() {
    side.innerHTML = '';
    for (const place of PLACES) {
      if (place.path !== TRASH_VIEW && !exists(place.path)) continue;
      const item = document.createElement('button');
      item.type = 'button';
      item.innerHTML = `${ICONS[place.icon]}<span>${E(place.label)}</span>`;
      item.classList.toggle('on', currentPath === place.path);
      item.addEventListener('click', () => go(place.path));
      side.appendChild(item);
    }
  }

  function renderCrumbs() {
    crumbs.innerHTML = '';
    if (currentPath === TRASH_VIEW) {
      crumbs.textContent = 'Trash';
      return;
    }
    const parts = currentPath.split('/').filter(Boolean);
    const add = (label, path) => {
      const crumb = document.createElement('button');
      crumb.type = 'button';
      crumb.textContent = label;
      crumb.addEventListener('click', () => go(path));
      crumbs.appendChild(crumb);
    };
    add('/', '/');
    parts.forEach((part, i) => {
      if (i) crumbs.appendChild(document.createTextNode('/'));
      add(part, `/${parts.slice(0, i + 1).join('/')}`);
    });
  }

  /** The entries shown at the current currentPath. */
  function currentEntries() {
    if (currentPath === TRASH_VIEW) {
      const listing = ctx.list(TRASH_FILES);
      return (listing.entries || []).map((entry) => ({ ...entry, info: trashInfo(entry.name) }));
    }
    const listing = ctx.list(currentPath);
    if (listing.error) {
      say(listing.error, true);
      return [];
    }
    return listing.entries
      .filter((entry) => showHidden || !entry.name.startsWith('.'))
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
  }

  function render() {
    const inTrash = currentPath === TRASH_VIEW;
    app.setTitle(inTrash ? 'Trash' : `Files — ${prettyPath(currentPath)}`);
    renderSide();
    renderCrumbs();
    const entries = currentEntries();
    if (!entries.some((entry) => entry.name === selected)) selected = '';

    grid.innerHTML = '';
    if (!entries.length) {
      const empty = document.createElement('div');
      empty.className = 'files-empty';
      empty.textContent = inTrash ? 'The Trash is empty.' : 'This folder is empty.';
      grid.appendChild(empty);
    }
    for (const entry of entries) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'files-item';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(entry.name === selected));
      item.classList.toggle('sel', entry.name === selected);
      item.title = inTrash
        ? `${entry.name} — from ${prettyPath(entry.info.path || '?')}, deleted ${entry.info.date}`
        : `${entry.name} — ${sizeLabel(entry)}`;
      item.innerHTML =
        `<span class="files-icon${entry.type === 'dir' ? ' dir' : ''}" aria-hidden="true">${iconFor(entry)}</span>` +
        `<span class="files-name">${E(entry.name)}</span>` +
        (inTrash
          ? `<span class="files-meta">${E(prettyPath(parentOf(entry.info.path || '/')))}</span>`
          : '');
      item.addEventListener('click', () => select(entry.name));
      item.addEventListener('dblclick', () => openEntry(entry));
      item.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') openEntry(entry);
        if (event.key === 'F2' && !inTrash) startRename(entry.name);
        if (event.key === 'Delete' || event.key === 'Backspace') {
          event.preventDefault();
          select(entry.name);
          removeSelected();
        }
      });
      grid.appendChild(item);
    }

    // Toolbar: what applies here.
    const show = (act, visible) => (button(act).hidden = !visible);
    show('mkdir', !inTrash);
    show('touch', !inTrash);
    show('hidden', !inTrash);
    show('trash', !inTrash);
    show('restore', inTrash);
    show('purge', inTrash);
    show('empty', inTrash);
    button('trash').disabled = !selected;
    button('restore').disabled = !selected;
    button('purge').disabled = !selected;
    button('empty').disabled = !entries.length;
    button('up').disabled = inTrash || currentPath === '/';
    button('back').disabled = !backStack.length;
    button('hidden').setAttribute('aria-pressed', String(showHidden));

    const count = `${entries.length} item${entries.length === 1 ? '' : 's'}`;
    if (message) showStatus(message.text, message.isError);
    else showStatus(selected ? `${count} · “${selected}” selected` : count, false);
  }

  // Many changes arrive at once (a moved tree is one event per file): redraw once.
  let pending = false;
  const scheduleRender = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (app.win.isConnected) render();
    });
  };

  // ---- actions ----
  function go(path, remember = true) {
    if (path !== TRASH_VIEW) {
      const listing = ctx.list(path);
      if (listing.error) {
        say(listing.error, true);
        return;
      }
    }
    if (remember && path !== currentPath) backStack.push(currentPath);
    currentPath = path;
    selected = '';
    message = null;
    render();
  }

  function select(name) {
    selected = name;
    message = null;
    render();
    grid.querySelector('.files-item.sel')?.focus();
  }

  function openEntry(entry) {
    if (currentPath === TRASH_VIEW) {
      // Like a real desktop: trashed items open read-only from the trash.
      if (entry.type === 'file')
        ctx.launch('textedit', ['--read-only', joinPath(TRASH_FILES, entry.name)]);
      return;
    }
    const path = joinPath(currentPath, entry.name);
    if (entry.type === 'dir') go(path);
    else ctx.launch('textedit', [path]);
  }

  function removeSelected() {
    if (!selected) return;
    if (currentPath === TRASH_VIEW) {
      purge(selected);
      say(`“${selected}” deleted forever`);
      selected = '';
      render();
      return;
    }
    const name = selected;
    const failed = moveToTrash(joinPath(currentPath, name));
    if (failed) say(`cannot move “${name}” to the Trash: ${failed}`, true);
    else say(`“${name}” moved to the Trash`);
    selected = '';
    render();
  }

  function restoreSelected() {
    if (!selected) return;
    const name = selected;
    const failed = restore(name);
    if (failed) say(`cannot restore “${name}”: ${failed}`, true);
    else say(`“${name}” restored`);
    selected = '';
    render();
  }

  function emptyTrash() {
    for (const entry of ctx.list(TRASH_FILES).entries || []) purge(entry.name);
    say('Trash emptied');
    render();
  }

  function duplicate(name) {
    const copyName = freeName(currentPath, name);
    const failed = copyTree(joinPath(currentPath, name), joinPath(currentPath, copyName));
    if (failed) say(`cannot duplicate “${name}”: ${failed}`, true);
    else {
      selected = copyName;
      say(`“${name}” duplicated as “${copyName}”`);
    }
    render();
  }

  /** Renames by copy-then-remove (the filesystem has no move operation). */
  function rename(oldName, newName) {
    if (!newName || newName === oldName) return null;
    if (newName.includes('/')) return 'a name cannot contain “/”';
    const from = joinPath(currentPath, oldName);
    const to = joinPath(currentPath, newName);
    if (exists(to)) return `“${newName}” already exists`;
    const copied = copyTree(from, to);
    if (copied) {
      ctx.rm(to, true, true);
      return copied;
    }
    const removed = ctx.rm(from, true);
    if (removed) {
      ctx.rm(to, true, true);
      return removed;
    }
    return null;
  }

  /** Swaps the selected tile's label for a text field (Enter renames, Escape cancels). */
  function startRename(name) {
    selected = name;
    message = null;
    render();
    const tile = grid.querySelector('.files-item.sel');
    if (!tile) return;
    // A button cannot hold a text field: stand a plain tile in for it meanwhile.
    const editor = document.createElement('div');
    editor.className = 'files-item sel';
    editor.innerHTML = `${tile.querySelector('.files-icon').outerHTML}<input class="files-rename" type="text" spellcheck="false" autocomplete="off" aria-label="New name" />`;
    tile.replaceWith(editor);
    const field = editor.querySelector('input');
    field.value = name;
    field.focus();
    // Preselect the stem, so typing keeps the extension.
    const dot = name.lastIndexOf('.');
    field.setSelectionRange(0, dot > 0 ? dot : name.length);
    let done = false;
    const finish = (commit) => {
      if (done) return;
      done = true;
      const newName = field.value.trim();
      const failed = commit ? rename(name, newName) : null;
      if (failed) say(`cannot rename “${name}”: ${failed}`, true);
      else if (commit && newName && newName !== name) {
        selected = newName;
        say(`“${name}” renamed to “${newName}”`);
      }
      render();
    };
    field.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Enter') finish(true);
      if (event.key === 'Escape') finish(false);
    });
    field.addEventListener('blur', () => finish(true));
  }

  // ---- context menu (right-click, or the keyboard's menu key) ----
  const menu = document.createElement('div');
  menu.className = 'files-menu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  app.body.querySelector('.files-app').appendChild(menu);
  const closeMenu = () => {
    menu.hidden = true;
  };

  /** Shows `items` ([label, action] pairs, null for a separator) at the pointer. */
  function openMenu(event, items) {
    menu.innerHTML = '';
    for (const entry of items) {
      if (!entry) {
        menu.appendChild(document.createElement('hr'));
        continue;
      }
      const [label, action] = entry;
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.setAttribute('role', 'menuitem');
      choice.textContent = label;
      choice.addEventListener('click', () => {
        closeMenu();
        action();
      });
      menu.appendChild(choice);
    }
    menu.hidden = false;
    // Place it at the pointer, kept inside the window.
    const frame = app.body.getBoundingClientRect();
    const left = Math.min(event.clientX - frame.left, frame.width - menu.offsetWidth - 6);
    const top = Math.min(event.clientY - frame.top, frame.height - menu.offsetHeight - 6);
    menu.style.left = `${Math.max(6, left)}px`;
    menu.style.top = `${Math.max(6, top)}px`;
    menu.querySelector('button')?.focus();
  }

  grid.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const tile = event.target.closest('.files-item');
    const name = tile?.querySelector('.files-name')?.textContent || '';
    const inTrash = currentPath === TRASH_VIEW;
    if (name) {
      selected = name;
      message = null;
      render();
      const entry = currentEntries().find((candidate) => candidate.name === name);
      if (!entry) return;
      openMenu(
        event,
        inTrash
          ? [
              ...(entry.type === 'file' ? [['Open', () => openEntry(entry)]] : []),
              ['Put Back', restoreSelected],
              null,
              ['Delete Forever', removeSelected],
            ]
          : [
              ['Open', () => openEntry(entry)],
              null,
              ['Rename…', () => startRename(name)],
              ['Duplicate', () => duplicate(name)],
              null,
              ['Move to Trash', removeSelected],
            ],
      );
    } else {
      openMenu(
        event,
        inTrash
          ? [['Empty Trash', emptyTrash]]
          : [
              ['New Folder', () => create('dir')],
              ['New File', () => create('file')],
              null,
              [
                showHidden ? 'Hide Hidden Files' : 'Show Hidden Files',
                () => {
                  showHidden = !showHidden;
                  render();
                },
              ],
            ],
      );
    }
  });
  app.win.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.files-menu')) closeMenu();
  });
  app.win.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu();
  });

  function create(kind) {
    const base = kind === 'dir' ? 'New folder' : 'untitled.txt';
    const name = freeName(currentPath, base);
    const path = joinPath(currentPath, name);
    const failed = kind === 'dir' ? ctx.mkdir(path) : ctx.touch(path);
    if (failed) say(failed, true);
    else {
      selected = name;
      render();
      if (kind === 'file') ctx.launch('textedit', [path]);
    }
  }

  app.body.querySelector('.files-bar').addEventListener('click', (event) => {
    const act = event.target.closest('button')?.dataset.act;
    if (!act) return;
    if (act === 'back' && backStack.length) go(backStack.pop(), false);
    else if (act === 'up') go(parentOf(currentPath));
    else if (act === 'mkdir') create('dir');
    else if (act === 'touch') create('file');
    else if (act === 'hidden') {
      showHidden = !showHidden;
      render();
    } else if (act === 'trash' || act === 'purge') removeSelected();
    else if (act === 'restore') restoreSelected();
    else if (act === 'empty') emptyTrash();
  });
  // A click on the background clears the selection.
  grid.addEventListener('click', (event) => {
    if (event.target === grid) select('');
  });

  // Live view: any change, from any window or terminal, redraws the listing.
  unsubscribe = ctx.onFsChange(scheduleRender);
  render();
---
