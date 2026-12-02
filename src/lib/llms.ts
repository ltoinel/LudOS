/**
 * Build-time generators for `/llms.txt` and `/llms-full.txt` (llmstxt.org):
 * a Markdown map of the site for LLMs and AI answer engines, which read text
 * far more reliably than the JavaScript terminal. Everything derives from the
 * site config and the `root/` content — nothing is hard-coded here.
 */
import { commandDefs, homeDocs, indexedRoutes, lastmod, manForPage, shortDesc } from './content.ts';
import { sameAs, site } from '../site.config.ts';

const BASE = site.url.replace(/\/$/, '');
const pageUrl = (slug: string): string => `${BASE}/${slug}/`;

const docSlugs = new Set(homeDocs.map((d) => d.name.replace(/\.md$/, '')));
const commandsByName = new Map(commandDefs.map((c) => [c.name, c]));

// Indexed routes split in documents (`~/*.md`) and command pages, in a stable order.
const docRoutes = indexedRoutes.filter((r) => docSlugs.has(r.slug));
const commandRoutes = indexedRoutes
  .filter((r) => !docSlugs.has(r.slug))
  .sort((a, b) => a.slug.localeCompare(b.slug));

/** Title + summary block shared by both files (the llms.txt required header). */
function header(): string[] {
  return [
    `# ${site.name}`,
    '',
    `> ${site.tagline}`,
    '',
    site.bio,
    '',
    `${site.name}: ${site.role} at ${site.company}. This site is an interactive terminal: ` +
      'every page below is also a shell command, and each command page carries its manual ' +
      'as plain HTML.',
    '',
  ];
}

/** `/llms.txt`: the curated index — documents, tools and profiles, one link each. */
export function llmsTxt(): string {
  return [
    ...header(),
    '## About',
    '',
    ...docRoutes.map((r) => `- [${r.title}](${pageUrl(r.slug)}): ${r.desc}`),
    '',
    '## Tools',
    '',
    ...commandRoutes.map((r) => `- [${r.slug}](${pageUrl(r.slug)}): ${shortDesc(r.desc)}`),
    '',
    ...(sameAs.length ? ['## Profiles', '', ...sameAs.map((url) => `- ${url}`), ''] : []),
    '## Optional',
    '',
    `- [Full content](${BASE}/llms-full.txt): every document and tool manual in one file`,
    `- Markdown pages: every page \`/<page>/\` has a plain Markdown twin at \`/<page>.md\` (e.g. ${BASE}/about.md)`,
    `- [Sitemap](${BASE}/sitemap.xml)`,
    '',
  ].join('\n');
}

/**
 * A page's content as Markdown: the document itself, or the command's manual
 * (its heading being "name — what it does"). Null when the slug has no page.
 */
function pageBody(slug: string): string | null {
  if (docSlugs.has(slug)) {
    return (homeDocs.find((d) => d.name === `${slug}.md`)?.content ?? '').trim();
  }
  const route = commandRoutes.find((r) => r.slug === slug);
  if (!route) return null;
  const man = commandsByName.get(slug)?.man;
  const body = man ? manForPage(man).trim() : `# ${slug}\n\n${route.desc}`;
  // Dropping the NAME section can leave a run of blank lines behind.
  return body.replace(/\n{3,}/g, '\n\n');
}

/** Slugs with a Markdown twin (`/<slug>.md`): every indexed page. */
export const markdownSlugs: string[] = indexedRoutes.map((r) => r.slug);

/**
 * `/<slug>.md`: the Markdown twin of a page, for LLMs and agents that would
 * rather not parse the HTML terminal. It names its canonical HTML page — the
 * URL to cite — and its last update.
 */
export function pageMarkdown(slug: string): string | null {
  const body = pageBody(slug);
  if (body === null) return null;
  const updated = lastmod(slug);
  return [
    body,
    '',
    '---',
    '',
    `Source: ${pageUrl(slug)}`,
    ...(updated ? [`Last updated: ${updated}`] : []),
    `Author: ${site.name}`,
    '',
  ].join('\n');
}

/** `/llms-full.txt`: the same map with the full documents and tool manuals inlined. */
export function llmsFullTxt(): string {
  // Each page body, its headings demoted two levels to nest under "## About" /
  // "## Tools", followed by its canonical URL.
  const section = (slug: string): string =>
    [
      (pageBody(slug) ?? '').replace(/^(#{1,4})\s/gm, '##$1 '),
      '',
      `Source: ${pageUrl(slug)}`,
      '',
    ].join('\n');
  return [
    ...header(),
    '## About',
    '',
    ...docRoutes.map((r) => section(r.slug)),
    '## Tools',
    '',
    ...commandRoutes.map((r) => section(r.slug)),
  ].join('\n');
}
