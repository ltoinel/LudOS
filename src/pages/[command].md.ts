import type { APIRoute, GetStaticPaths } from 'astro';
import { markdownSlugs, pageMarkdown } from '../lib/llms.ts';

export const prerender = true;

// The Markdown twin of every indexed page (`/about.md`, `/password.md`…), for
// LLMs and AI agents — announced by a `<link rel="alternate">` on its HTML page.
export const getStaticPaths: GetStaticPaths = () =>
  markdownSlugs.map((slug) => ({ params: { command: slug } }));

export const GET: APIRoute = ({ params }) =>
  new Response(pageMarkdown(params.command ?? '') ?? '', {
    headers: { 'content-type': 'text/markdown; charset=utf-8' },
  });
