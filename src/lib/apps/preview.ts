export interface PreviewFile {
  path: string;
  content: string;
}

/** `a/b.html` + `../c.css` → `c.css`. Returns null when the link leaves the project or is external. */
export function resolveLink(from: string, href: string): string | null {
  if (/^([a-z][a-z0-9+.-]*:|\/\/|#|data:)/i.test(href)) return null;
  const clean = href.split(/[?#]/)[0] ?? '';
  const parts = from.split('/').slice(0, -1);
  for (const seg of clean.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(seg);
  }
  return parts.join('/');
}

/** Which project file a link inside the preview means (`about`, `/about.html#team`, `./`), or null. */
export function resolvePage(files: PreviewFile[], from: string, href: string): string | null {
  const clean = href.split(/[?#]/)[0] ?? '';
  if (clean === '' || clean === '/' || clean === './')
    return files.some((f) => f.path === 'index.html') ? 'index.html' : null;
  const target = resolveLink(from, clean.startsWith('/') ? clean.slice(1) : clean);
  if (target === null) return null;
  const has = (p: string) => files.some((f) => f.path === p);
  return (
    [target, `${target}.html`, `${target}/index.html`].find((p) => p.endsWith('.html') && has(p)) ?? null
  );
}

/**
 * Keeps clicks inside the preview: a sandboxed page that follows a link would load Jack's own app
 * in the frame. Same-page links scroll, other pages and outside links are handed to the app.
 */
const GUARD = `(function(){
var send=function(m){m.jack=1;parent.postMessage(m,'*')};
document.addEventListener('click',function(e){
if(e.defaultPrevented)return;
var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a)return;
var h=a.getAttribute('href')||'';e.preventDefault();
if(h===''||h==='#'){window.scrollTo({top:0,behavior:'smooth'});return}
if(h.charAt(0)==='#'){var t=null;try{t=document.getElementById(decodeURIComponent(h.slice(1)))}catch(x){}
if(t)t.scrollIntoView({behavior:'smooth'});else send({type:'missing',href:h});return}
if(/^https?:/i.test(h)||h.indexOf('//')===0){send({type:'open',href:h});return}
if(/^(mailto:|tel:|javascript:|data:)/i.test(h))return;
send({type:'nav',href:h})},false);
document.addEventListener('submit',function(e){if(!e.defaultPrevented)e.preventDefault()},false);
})();`;

const escapeScript = (s: string) => s.replace(/<\/script/gi, '<\\/script');
const escapeStyle = (s: string) => s.replace(/<\/style/gi, '<\\/style');

/**
 * One self-contained HTML string for the preview iframe: the page's own CSS and JavaScript
 * files are inlined, so the preview needs no server. Clicking a link to another .html file shows that
 * page (pass it as `entry`); the default is `index.html` (or the first .html file).
 */
export function buildPreview(files: PreviewFile[], entry?: string): string | null {
  const byPath = new Map(files.map((f) => [f.path, f.content]));
  const page =
    entry && byPath.has(entry)
      ? entry
      : byPath.has('index.html')
        ? 'index.html'
        : files.find((f) => f.path.endsWith('.html'))?.path;
  if (!page) return null;
  let html = byPath.get(page) ?? '';
  html = html.replace(/<link\b[^>]*>/gi, (tag) => {
    if (!/rel\s*=\s*["']?stylesheet/i.test(tag)) return tag;
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    const target = href ? resolveLink(page, href) : null;
    const css = target ? byPath.get(target) : undefined;
    return css === undefined ? tag : `<style>${escapeStyle(css)}</style>`;
  });
  html = html.replace(
    /<script\b([^>]*)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
    (tag, a: string, src: string, b: string) => {
      const target = resolveLink(page, src);
      const js = target ? byPath.get(target) : undefined;
      const attrs = `${a} ${b}`.trim();
      return js === undefined ? tag : `<script${attrs ? ` ${attrs}` : ''}>${escapeScript(js)}</script>`;
    },
  );
  const guard = `<script>${escapeScript(GUARD)}</script>`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + guard) : guard + html;
}

/** Download-friendly language label for the editor header. */
export function languageOf(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  return (
    (
      {
        html: 'HTML',
        css: 'CSS',
        js: 'JavaScript',
        mjs: 'JavaScript',
        json: 'JSON',
        md: 'Markdown',
        ts: 'TypeScript',
        svg: 'SVG',
        txt: 'Text',
      } as Record<string, string>
    )[ext] ?? 'Text'
  );
}

/** Folders first, then files, both A–Z, so the tree reads like an editor's. */
export function sortPaths(paths: string[]): string[] {
  return [...paths].sort((a, b) => {
    const ad = a.includes('/');
    const bd = b.includes('/');
    if (ad !== bd) return ad ? -1 : 1;
    return a.localeCompare(b);
  });
}
