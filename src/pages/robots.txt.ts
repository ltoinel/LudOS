import type { APIRoute } from 'astro';
import { site } from '../site.config.ts';

export const prerender = true;

// Generated so the sitemap URL follows `site.url` instead of a hard-coded domain.
// llms.txt has no robots directive: it is announced as a comment, which crawlers
// ignore and AI agents reading the file can follow.
const body = [
  'User-agent: *',
  'Allow: /',
  '',
  `Sitemap: ${site.url}/sitemap.xml`,
  '',
  `# Content map for LLMs and AI agents: ${site.url}/llms.txt (full text: ${site.url}/llms-full.txt)`,
  '',
].join('\n');

export const GET: APIRoute = () =>
  new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
