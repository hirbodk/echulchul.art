// robots.txt: closed on preview builds (SITE_NOINDEX=1), open on the real site.
import type { APIRoute } from 'astro';

export const GET: APIRoute = () => {
  const body = process.env.SITE_NOINDEX === '1'
    ? 'User-agent: *\nDisallow: /\n'
    : 'User-agent: *\nAllow: /\n';
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
