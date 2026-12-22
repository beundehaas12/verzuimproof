// Use the same trusted origin for the build, server-rendered pages and sitemap.
export function publicOrigin(env) {
  const setting = env.SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL && 'https://' + env.VERCEL_PROJECT_PRODUCTION_URL);
  if (!setting) return '';
  const site = new URL(setting);
  if (site.protocol !== 'https:' || site.pathname !== '/' || site.search || site.hash || site.username || site.password) {
    throw Error('SITE_URL moet een HTTPS-domein zijn zonder pad of inloggegevens.');
  }
  return site.origin;
}
