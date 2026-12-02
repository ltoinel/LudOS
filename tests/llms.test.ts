import { describe, expect, it } from 'vitest';
import { llmsFullTxt, llmsTxt, markdownSlugs, pageMarkdown } from '../src/lib/llms.ts';
import { site } from '../src/site.config.ts';

describe('llms.txt', () => {
  it('starts with the site name and links the indexed pages', () => {
    const txt = llmsTxt();
    expect(txt.startsWith(`# ${site.name}\n`)).toBe(true);
    expect(txt).toContain(`(${site.url}/about/)`);
    expect(txt).toContain(`${site.url}/llms-full.txt`);
  });

  it('inlines every page in llms-full.txt', () => {
    const full = llmsFullTxt();
    for (const slug of markdownSlugs) expect(full).toContain(`Source: ${site.url}/${slug}/`);
  });
});

describe('pageMarkdown', () => {
  it('renders a document with its canonical URL', () => {
    const md = pageMarkdown('about');
    expect(md).toMatch(/^# About\n/);
    expect(md).toContain(`Source: ${site.url}/about/`);
  });

  it('renders a command manual under a "name — what it does" heading', () => {
    expect(pageMarkdown('password')).toMatch(/^# password — /);
  });

  it('returns null for a slug without a page', () => {
    expect(pageMarkdown('no-such-page')).toBeNull();
    expect(pageMarkdown('rm')).toBeNull(); // `page: false`
  });
});
