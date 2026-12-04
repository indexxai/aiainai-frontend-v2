/**
 * Top-level words of the website that are real pages. A person's handle can never be one of them,
 * so `/<handle>/<project>` never collides with a page. Keep in step with RESERVED in the backend
 * (src/apps/apps.publish.ts); a test checks every folder under src/app is listed here.
 */
export const RESERVED = new Set([
  'api',
  'apps',
  'app',
  'activity',
  'admin',
  'approvals',
  'assets',
  'browser',
  'captain-jack',
  'chat',
  'connections',
  'dashboard',
  'docs',
  'files',
  'for',
  'help',
  'home',
  'image',
  'images',
  'inbox',
  'jack',
  'landing',
  'login',
  'logout',
  'memory',
  'preview',
  'projects',
  'research',
  'settings',
  's',
  'signin',
  'signup',
  'sites',
  'support',
  'wallet',
  'www',
  'forgot',
  'reset',
  'verify',
  'welcome',
  'healthz',
  'static',
  'public',
  'billing',
  'me',
]);

/** `/handle/project` or deeper, where the first word is not a page of the website. */
export function isSitePath(pathname: string): boolean {
  const parts = pathname.split('/');
  return parts.length >= 3 && !!parts[1] && !!parts[2] && !RESERVED.has(parts[1]!.toLowerCase());
}
