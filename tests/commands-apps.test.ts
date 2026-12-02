/**
 * Runtime tests for the desktop apps (`files`, `textedit`, `assistant`): each
 * `root/bin/<name>.md` runs as the shell runs it, over a real VFS and a
 * minimal stand-in for the DOM. The apps only draw into their window, so the
 * stand-in records what they build (elements, listeners, text) and the tests
 * drive them the way a visitor would — a click on a tile, a toolbar button,
 * a key — then assert on the filesystem.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVfs, vdir, type VNode } from '../src/lib/vfs.ts';
import { runCommand } from './run-command.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Listener = (event: Record<string, unknown>) => unknown;

/** Just enough of an element: children, listeners, and a stable child per selector. */
class FakeElement {
  children: FakeElement[] = [];
  listeners: Record<string, Listener[]> = {};
  dataset: Record<string, string> = {};
  style: Record<string, unknown> = { setProperty: () => {} };
  className = '';
  textContent = '';
  value = '';
  hidden = false;
  disabled = false;
  readOnly = false;
  isConnected = true;
  private html = '';
  private found = new Map<string, FakeElement>();
  private classes = new Set<string>();
  classList = {
    add: (name: string) => void this.classes.add(name),
    remove: (name: string) => void this.classes.delete(name),
    contains: (name: string) => this.classes.has(name),
    toggle: (name: string, on?: boolean) =>
      void (on === false ? this.classes.delete(name) : this.classes.add(name)),
  };

  get innerHTML(): string {
    return this.html;
  }
  /** Setting the markup starts the content over, as in a browser. */
  set innerHTML(html: string) {
    this.html = html;
    this.children = [];
  }
  get outerHTML(): string {
    return this.html;
  }

  /** The same stand-in for the same selector, so a test can reach what the app wired. */
  querySelector(selector: string): FakeElement {
    let child = this.found.get(selector);
    if (!child) this.found.set(selector, (child = new FakeElement()));
    return child;
  }
  querySelectorAll(): FakeElement[] {
    return [];
  }
  appendChild(child: FakeElement): FakeElement {
    this.children.push(child);
    return child;
  }
  addEventListener(type: string, listener: Listener): void {
    (this.listeners[type] ??= []).push(listener);
  }
  /** Calls the listeners of `type`, as the browser would on that event. */
  fire(type: string, event: Record<string, unknown> = {}): unknown[] {
    return (this.listeners[type] ?? []).map((listener) => listener(event));
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 0, height: 0 };
  }
  closest(): null {
    return null;
  }
  setAttribute(): void {}
  getAttribute(): null {
    return null;
  }
  focus(): void {}
  select(): void {}
  setSelectionRange(): void {}
  remove(): void {}
  replaceWith(): void {}
}

const file = (content: string): VNode => ({ type: 'file', content });

/** A small tree, the `ctx` an app needs, and handles on the window it opens. */
function makeDesktop() {
  const vfs = createVfs({
    root: vdir({
      home: vdir({
        guest: vdir({
          'about.md': file('# About\n\nJane builds things.'),
          'notes.txt': file('hello'),
          docs: vdir({ 'a.txt': file('A') }),
        }),
      }),
      etc: vdir({ motd: file('welcome') }),
      root: vdir({ 'secret.txt': file('s3cret') }),
    }),
    home: '/home/guest',
    storage: null,
  });

  const created: FakeElement[] = [];
  vi.stubGlobal('document', {
    getElementById: () => null,
    createElement: () => {
      const element = new FakeElement();
      created.push(element);
      return element;
    },
    createTextNode: () => new FakeElement(),
    head: new FakeElement(),
  });

  const body = new FakeElement();
  const win = new FakeElement();
  const state = { title: '', opened: false };
  const launch = vi.fn(() => true);
  const ctx = {
    cfg: {
      host: 'example.test',
      user: 'guest',
      home: '/home/guest',
      links: {},
      profile: { name: 'Jane Doe' },
    },
    cwd: () => vfs.cwd(),
    list: (arg?: string) => vfs.listPath(arg),
    read: (arg: string) => vfs.readPath(arg),
    mkdir: (path: string, parents = false) => vfs.mutate('mkdir', path, { p: parents }),
    touch: (path: string) => vfs.mutate('touch', path, {}),
    write: (path: string, content: string) => vfs.mutate('write', path, { content }),
    rm: (path: string, recursive = false, force = false) =>
      vfs.mutate('rm', path, { r: recursive, f: force }),
    window: (opts: { title: string }) => {
      state.opened = true;
      state.title = opts.title;
      return { win, body, setTitle: (title: string) => void (state.title = title), close() {} };
    },
    launch,
    onFsChange: () => () => {},
  };

  const content = (path: string): string | undefined => {
    const node = vfs.nodeAt(path);
    return node?.type === 'file' ? node.content : undefined;
  };
  const names = (path: string): string[] => (vfs.listPath(path).entries ?? []).map((e) => e.name);
  return { vfs, ctx, body, win, created, state, launch, content, names };
}

type Desktop = ReturnType<typeof makeDesktop>;

/* ------------------------------- files ------------------------------- */

/** The tile of `name` in the file manager's grid. */
const tile = (desk: Desktop, name: string): FakeElement => {
  const found = desk.body
    .querySelector('.files-grid')
    .children.find((child) => child.innerHTML.includes(`>${name}</span>`));
  if (!found) throw new Error(`no tile for ${name}`);
  return found;
};
/** Clicks a toolbar button of the file manager. */
const toolbar = (desk: Desktop, act: string): void => {
  desk.body
    .querySelector('.files-bar')
    .fire('click', { target: { closest: () => ({ dataset: { act } }) } });
};
/** Opens a place of the sidebar (Home, Trash…). */
const place = (desk: Desktop, label: string): void => {
  const entry = desk.body
    .querySelector('.files-side')
    .children.find((child) => child.innerHTML.includes(`<span>${label}</span>`));
  if (!entry) throw new Error(`no place ${label}`);
  entry.fire('click');
};
const status = (desk: Desktop): string => desk.body.querySelector('.files-status').textContent;

const TRASH = '/home/guest/.local/share/Trash';

describe('files', () => {
  it('opens on the home directory and lists it', async () => {
    const desk = makeDesktop();
    const { err } = await runCommand('files', [], { ctx: desk.ctx });
    expect(err).toEqual([]);
    expect(desk.state.title).toBe('Files — ~');
    expect(() => tile(desk, 'notes.txt')).not.toThrow();
    expect(() => tile(desk, 'docs')).not.toThrow();
  });

  it('reports a missing directory without opening a window', async () => {
    const desk = makeDesktop();
    const { err } = await runCommand('files', ['/nowhere'], { ctx: desk.ctx });
    expect(err[0]).toContain('No such file or directory');
    expect(desk.state.opened).toBe(false);
  });

  it('moves a file to the Trash with its origin, and puts it back', async () => {
    const desk = makeDesktop();
    await runCommand('files', [], { ctx: desk.ctx });
    tile(desk, 'notes.txt').fire('click');
    toolbar(desk, 'trash');

    expect(desk.content('/home/guest/notes.txt')).toBeUndefined();
    expect(desk.content(`${TRASH}/files/notes.txt`)).toBe('hello');
    expect(desk.content(`${TRASH}/info/notes.txt.trashinfo`)).toContain(
      'Path=/home/guest/notes.txt',
    );
    expect(status(desk)).toContain('moved to the Trash');

    place(desk, 'Trash');
    expect(desk.state.title).toBe('Trash');
    tile(desk, 'notes.txt').fire('click');
    toolbar(desk, 'restore');

    expect(desk.content('/home/guest/notes.txt')).toBe('hello');
    expect(desk.names(`${TRASH}/files`)).toEqual([]);
    expect(desk.names(`${TRASH}/info`)).toEqual([]);
  });

  it('trashes a whole folder and empties the Trash for good', async () => {
    const desk = makeDesktop();
    await runCommand('files', [], { ctx: desk.ctx });
    tile(desk, 'docs').fire('click');
    toolbar(desk, 'trash');
    expect(desk.vfs.nodeAt('/home/guest/docs')).toBeUndefined();
    expect(desk.content(`${TRASH}/files/docs/a.txt`)).toBe('A');

    place(desk, 'Trash');
    toolbar(desk, 'empty');
    expect(desk.names(`${TRASH}/files`)).toEqual([]);
    expect(desk.vfs.nodeAt('/home/guest/docs')).toBeUndefined();
  });

  it('keeps two trashed files of the same name apart', async () => {
    const desk = makeDesktop();
    await runCommand('files', [], { ctx: desk.ctx });
    tile(desk, 'notes.txt').fire('click');
    toolbar(desk, 'trash');
    desk.ctx.write('/home/guest/notes.txt', 'second');
    place(desk, 'Home');
    tile(desk, 'notes.txt').fire('click');
    toolbar(desk, 'trash');
    expect(desk.names(`${TRASH}/files`)).toEqual(['notes (2).txt', 'notes.txt']);
    expect(desk.content(`${TRASH}/files/notes (2).txt`)).toBe('second');
  });

  it('refuses to trash what the guest may not remove, leaving it in place', async () => {
    const desk = makeDesktop();
    await runCommand('files', ['/etc'], { ctx: desk.ctx });
    tile(desk, 'motd').fire('click');
    toolbar(desk, 'trash');
    expect(desk.content('/etc/motd')).toBe('welcome');
    expect(desk.names(`${TRASH}/files`)).toEqual([]);
    expect(status(desk)).toContain('cannot move');
  });

  it('renames with F2 and creates folders from the toolbar', async () => {
    const desk = makeDesktop();
    await runCommand('files', [], { ctx: desk.ctx });
    tile(desk, 'notes.txt').fire('keydown', { key: 'F2' });
    // The rename field stands in the tile created last.
    const editor = desk.created.filter((element) => element.className === 'files-item sel').pop();
    const field = editor!.querySelector('input');
    expect(field.value).toBe('notes.txt');
    field.value = 'todo.txt';
    field.fire('keydown', { key: 'Enter', stopPropagation() {} });
    expect(desk.content('/home/guest/todo.txt')).toBe('hello');
    expect(desk.content('/home/guest/notes.txt')).toBeUndefined();

    toolbar(desk, 'mkdir');
    expect(desk.vfs.nodeAt('/home/guest/New folder')?.type).toBe('dir');
  });

  it('opens a file in textedit on double-click', async () => {
    const desk = makeDesktop();
    await runCommand('files', [], { ctx: desk.ctx });
    tile(desk, 'about.md').fire('dblclick');
    expect(desk.launch).toHaveBeenCalledWith('textedit', ['/home/guest/about.md']);
  });
});

/* ------------------------------ textedit ----------------------------- */

const editorBar = (desk: Desktop, act: string): void => {
  desk.body.querySelector('.te-bar').fire('click', {
    target: { closest: () => ({ dataset: { act } }) },
  });
};

describe('textedit', () => {
  it('loads a file, marks it modified and saves it', async () => {
    const desk = makeDesktop();
    await runCommand('textedit', ['notes.txt'], { ctx: desk.ctx });
    const text = desk.body.querySelector('.te-text');
    expect(text.value).toBe('hello');
    expect(desk.state.title).toBe('notes.txt — TextEdit');

    text.value = 'hello world';
    text.fire('input');
    expect(desk.state.title).toBe('• notes.txt — TextEdit');

    editorBar(desk, 'save');
    expect(desk.content('/home/guest/notes.txt')).toBe('hello world');
    expect(desk.state.title).toBe('notes.txt — TextEdit');
  });

  it('saves with Ctrl+S and creates a missing file on the first save', async () => {
    const desk = makeDesktop();
    await runCommand('textedit', ['new.txt'], { ctx: desk.ctx });
    desk.body.querySelector('.te-text').value = 'fresh';
    desk.win.fire('keydown', { key: 's', ctrlKey: true, preventDefault() {} });
    expect(desk.content('/home/guest/new.txt')).toBe('fresh');
  });

  it('resolves an implicit .md name', async () => {
    const desk = makeDesktop();
    await runCommand('textedit', ['about'], { ctx: desk.ctx });
    expect(desk.state.title).toBe('about.md — TextEdit');
  });

  it('never writes in read-only mode', async () => {
    const desk = makeDesktop();
    await runCommand('textedit', ['--read-only', 'notes.txt'], { ctx: desk.ctx });
    const text = desk.body.querySelector('.te-text');
    expect(text.readOnly).toBe(true);
    text.value = 'tampered';
    editorBar(desk, 'save');
    expect(desk.content('/home/guest/notes.txt')).toBe('hello');
  });

  it('reports a save the guest is not allowed to make', async () => {
    const desk = makeDesktop();
    await runCommand('textedit', ['/etc/motd'], { ctx: desk.ctx });
    desk.body.querySelector('.te-text').value = 'hacked';
    editorBar(desk, 'save');
    expect(desk.content('/etc/motd')).toBe('welcome');
    expect(desk.body.querySelector('.te-msg').textContent).toContain('cannot save');
  });

  it('refuses a file the guest may not read, without opening a window', async () => {
    const desk = makeDesktop();
    const { err } = await runCommand('textedit', ['/root/secret.txt'], { ctx: desk.ctx });
    expect(err[0]).toContain('Permission denied');
    expect(desk.state.opened).toBe(false);
  });
});

/* ------------------------------ assistant ---------------------------- */

interface ChatCall {
  messages: { role: string; content: string }[];
  onToken?: (delta: string, full: string) => void;
}

describe('assistant', () => {
  /** Sends `text` from the composer and waits for the answer to settle. */
  const say = async (desk: Desktop, text: string): Promise<void> => {
    const form = desk.body.querySelector('.as-form');
    form.querySelector('textarea').value = text;
    form.fire('submit', { preventDefault() {} });
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  const loadedModel = (answers: string[]) => {
    const chat = vi.fn(async (request: ChatCall) => {
      const content = answers.shift() ?? '';
      request.onToken?.(content, content);
      return { content, usage: null };
    });
    return {
      chat,
      llm: { state: () => ({ modelId: 'm', label: 'Test model' }), chat, interrupt() {} },
    };
  };

  it('grounds the model on the home documents and shows the answer', async () => {
    const desk = makeDesktop();
    const { chat, llm } = loadedModel(['Jane **builds** things.']);
    await runCommand('assistant', [], { ctx: { ...desk.ctx, llm } });
    await say(desk, 'Who is Jane?');

    const { messages } = chat.mock.calls[0][0];
    expect(messages[0].role).toBe('system');
    expect(messages[0].content).toContain('Jane Doe');
    expect(messages[0].content).toContain('Jane builds things.');
    expect(messages.at(-1)).toEqual({ role: 'user', content: 'Who is Jane?' });

    const answer = desk.created.find((element) => element.className === 'as-msg bot');
    expect(answer?.innerHTML).toContain('<strong>builds</strong>');
  });

  it('remembers the completed exchanges, and forgets them on a new chat', async () => {
    const desk = makeDesktop();
    const { chat, llm } = loadedModel(['first answer', 'second answer', 'third answer']);
    await runCommand('assistant', [], { ctx: { ...desk.ctx, llm } });
    await say(desk, 'one');
    await say(desk, 'two');
    expect(chat.mock.calls[1][0].messages.map((m) => m.content).slice(1)).toEqual([
      'one',
      'first answer',
      'two',
    ]);

    desk.body.querySelector('[data-act="new"]').fire('click');
    await say(desk, 'three');
    expect(chat.mock.calls[2][0].messages.map((m) => m.content).slice(1)).toEqual(['three']);
  });

  it('escapes what the model writes', async () => {
    const desk = makeDesktop();
    const { llm } = loadedModel(['<img src=x onerror=alert(1)>']);
    await runCommand('assistant', [], { ctx: { ...desk.ctx, llm } });
    await say(desk, 'hi');
    const answer = desk.created.find((element) => element.className === 'as-msg bot');
    expect(answer?.innerHTML).not.toContain('<img');
    expect(answer?.innerHTML).toContain('&lt;img');
  });

  it('says so when no model could be loaded', async () => {
    const desk = makeDesktop();
    const chat = vi.fn();
    const llm = {
      state: () => ({ modelId: null }),
      ensure: async () => null,
      chat,
      interrupt() {},
    };
    await runCommand('assistant', [], { ctx: { ...desk.ctx, llm } });
    await say(desk, 'hi');
    expect(chat).not.toHaveBeenCalled();
    const error = desk.created.find((element) => element.className === 'as-msg err');
    expect(error?.textContent).toContain('No model loaded');
  });
});
