import type { APIRoute } from 'astro';
import { llmsFullTxt } from '../lib/llms.ts';

export const prerender = true;

// Generated from the site config and the root/ content (see ../lib/llms).
export const GET: APIRoute = () =>
  new Response(llmsFullTxt(), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
