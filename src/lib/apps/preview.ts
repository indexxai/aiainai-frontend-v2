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
 * Storage for a page that has no storage of its own. The preview frame and the live site are
 * sandboxed (no identity), where localStorage throws, so a cart saved on the product page was lost
 * on the way to checkout. This keeps localStorage and sessionStorage in window.name, which a tab
 * (or a frame) keeps from page to page. It does nothing where real storage works.
 * The same code is added to live sites by the back end (apps.publish.ts): keep the two the same.
 */
export const STORAGE_SHIM = `(function(){try{window.localStorage.getItem('jk');return}catch(e){}
var P='jkstore:',d={l:{},s:{}};try{if(window.name.indexOf(P)===0){var o=JSON.parse(window.name.slice(P.length));if(o&&o.l&&o.s)d=o}}catch(e){}
var save=function(){try{window.name=P+JSON.stringify(d)}catch(e){}};
var make=function(k){var m=d[k],api={getItem:function(n){n=String(n);return Object.prototype.hasOwnProperty.call(m,n)?m[n]:null},setItem:function(n,v){m[String(n)]=String(v);save()},removeItem:function(n){delete m[String(n)];save()},clear:function(){for(var n in m)delete m[n];save()},key:function(i){return Object.keys(m)[i]||null}};
return typeof Proxy==='function'?new Proxy(api,{get:function(t,n){if(n==='length')return Object.keys(m).length;if(n in t)return t[n];return typeof n==='string'?t.getItem(n):undefined},set:function(t,n,v){t.setItem(n,v);return true},deleteProperty:function(t,n){t.removeItem(n);return true},has:function(t,n){return n in t||Object.prototype.hasOwnProperty.call(m,n)},ownKeys:function(){return Object.keys(m)},getOwnPropertyDescriptor:function(t,n){if(Object.prototype.hasOwnProperty.call(m,n))return{value:m[n],enumerable:true,configurable:true,writable:true}}}):api};
try{Object.defineProperty(window,'localStorage',{value:make('l'),configurable:true});Object.defineProperty(window,'sessionStorage',{value:make('s'),configurable:true})}catch(e){}})();`;

/**
 * Keeps clicks inside the preview: a sandboxed page that follows a link would load Jack's own app
 * in the frame. Same-page links scroll, other pages and outside links are handed to the app. Script
 * moves to another page (`location.href = 'checkout.html'`, rewritten to `__jk.href = …` by
 * `keepNavigation`) and forms whose action is another page go the same way.
 */
const GUARD = `(function(){
var send=function(m){m.jack=1;parent.postMessage(m,'*')};
var go=function(h){h=String(h==null?'':h);
if(h===''||h==='#'){window.scrollTo({top:0,behavior:'smooth'});return}
if(h.charAt(0)==='#'){var t=null;try{t=document.getElementById(decodeURIComponent(h.slice(1)))}catch(x){}if(t)t.scrollIntoView({behavior:'smooth'});return}
if(/^https?:/i.test(h)||h.indexOf('//')===0){send({type:'open',href:h});return}
if(/^(mailto:|tel:|javascript:|data:)/i.test(h))return;
send({type:'nav',href:h})};
window.__jk={assign:go,replace:go,get href(){return location.href},set href(h){go(h)}};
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
document.addEventListener('submit',function(e){if(e.defaultPrevented)return;e.preventDefault();
var f=e.target,h=f&&f.getAttribute&&f.getAttribute('action');if(h&&h.charAt(0)!=='#'&&!/^(https?:|\\/\\/|mailto:|javascript:)/i.test(h))go(h)},false);
})();`;

const escapeScript = (s: string) => s.replace(/<\/script/gi, '<\\/script');

/**
 * A page's script that moves to another page (`location.href = 'checkout.html'`) would load the
 * address in the sandboxed frame, which is Jack's own app, not the next page. In the preview only,
 * those moves go through the guard's `__jk`, which opens the page in the preview instead. Reading
 * the address (`location.search`) and reloading are left alone. The zip and the live site keep the
 * code as written.
 */
export function keepNavigation(js: string): string {
  return js
    .replace(
      /(?<![\w$.])(?<!(?:var|let|const)\s+)(?:window\.|self\.|document\.)?location(?:\.href)?\s*=(?![=>])/g,
      '__jk.href=',
    )
    .replace(/(?<![\w$.])(?:window\.|self\.|document\.)?location\.(assign|replace)\s*\(/g, '__jk.$1(');
}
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
      return js === undefined
        ? tag
        : `<script${attrs ? ` ${attrs}` : ''}>${escapeScript(keepNavigation(js))}</script>`;
    },
  );
  // Scripts written in the page itself, and onclick="location.href='…'" buttons.
  html = html.replace(
    /(<script\b(?![^>]*\bsrc=)[^>]*>)([\s\S]*?)(<\/script>)/gi,
    (_, open: string, js: string, close: string) => open + keepNavigation(js) + close,
  );
  html = html.replace(
    /(\son[a-z]+\s*=\s*)(["'])([\s\S]*?)\2/gi,
    (_, on: string, q: string, js: string) => on + q + keepNavigation(js) + q,
  );
  const guard = `<script>${escapeScript(STORAGE_SHIM)}\n${escapeScript(GUARD)}</script>`;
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
