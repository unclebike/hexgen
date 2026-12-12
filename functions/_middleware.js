// _middleware.js — Send the old pages.dev address to the site's own domain
//
// Only the project's production host redirects: preview deployments
// (<hash>.dialhex.pages.dev) still serve as themselves.

const OLD_HOST = 'dialhex.pages.dev';
const SITE = 'https://hexgen.unclebike.xyz';

export function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname !== OLD_HOST) return next();
  return Response.redirect(`${SITE}${url.pathname}${url.search}`, 301);
}
