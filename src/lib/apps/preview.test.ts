import { describe, expect, it } from 'vitest';
import { buildPreview, keepNavigation, resolveLink, resolvePage, sortPaths } from './preview';

describe('resolveLink', () => {
  it('resolves relative links and ignores external ones', () => {
    expect(resolveLink('index.html', 'app.js')).toBe('app.js');
    expect(resolveLink('pages/a.html', '../css/s.css?v=2')).toBe('css/s.css');
    expect(resolveLink('index.html', './x/y.js')).toBe('x/y.js');
    expect(resolveLink('index.html', 'https://cdn.example.com/x.js')).toBeNull();
    expect(resolveLink('index.html', '//cdn/x.js')).toBeNull();
    expect(resolveLink('index.html', '../../escape.js')).toBeNull();
  });
});

describe('buildPreview', () => {
  const files = [
    {
      path: 'index.html',
      content: '<link rel="stylesheet" href="style.css"><body><script src="app.js"></script></body>',
    },
    { path: 'style.css', content: 'b{color:red}' },
    { path: 'app.js', content: 'if (1 < 2) document.title = "</script>";' },
  ];
  it('inlines stylesheets and scripts', () => {
    const html = buildPreview(files)!;
    expect(html).toContain('<style>b{color:red}</style>');
    expect(html).toContain('<script>if (1 < 2)');
    expect(html).not.toContain('src="app.js"');
  });
  it('does not let a script close its own tag early', () => {
    expect(buildPreview(files)!.match(/<\/script>/g)).toHaveLength(2); // the link guard + the page script
  });
  it('keeps links it cannot find and returns null without a page', () => {
    expect(buildPreview([{ path: 'index.html', content: '<script src="missing.js"></script>' }])).toContain(
      'missing.js',
    );
    expect(buildPreview([{ path: 'a.js', content: '' }])).toBeNull();
  });
  it('falls back to the first html file', () => {
    expect(buildPreview([{ path: 'home.html', content: '<p>x</p>' }])).toContain('<p>x</p>');
  });
});

describe('sortPaths', () => {
  it('puts folders first', () => {
    expect(sortPaths(['z.js', 'a/b.js', 'a.js'])).toEqual(['a/b.js', 'a.js', 'z.js']);
  });
});

describe('links in the preview', () => {
  const files = [
    { path: 'index.html', content: '<html><head></head><body>hi</body></html>' },
    { path: 'about.html', content: '<p>about</p>' },
    { path: 'blog/post.html', content: '<p>post</p>' },
  ];
  it('guards clicks so the frame never loads the app', () => {
    const html = buildPreview(files)!;
    expect(html.indexOf('jack=1')).toBeGreaterThan(-1);
    expect(html.indexOf('<script>')).toBeLessThan(html.indexOf('hi</body>'));
  });
  it('finds the page a link means', () => {
    expect(resolvePage(files, 'index.html', 'about.html')).toBe('about.html');
    expect(resolvePage(files, 'index.html', '/about#team')).toBe('about.html');
    expect(resolvePage(files, 'about.html', '/')).toBe('index.html');
    expect(resolvePage(files, 'index.html', 'blog/post')).toBe('blog/post.html');
    expect(resolvePage(files, 'index.html', 'contact.html')).toBeNull();
    expect(resolvePage(files, 'index.html', '../../x.html')).toBeNull();
  });
});

it('the injected link guard is valid JavaScript', () => {
  const html = buildPreview([{ path: 'index.html', content: '<head></head>' }])!;
  const code = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;
  expect(() => new Function(code)).not.toThrow();
});

describe('pages that lead to other pages', () => {
  it('keeps script moves to another page inside the preview', () => {
    expect(keepNavigation("location.href = 'checkout.html';")).toBe("__jk.href= 'checkout.html';");
    expect(keepNavigation('window.location.href="pay.html"')).toBe('__jk.href="pay.html"');
    expect(keepNavigation("window.location = 'a.html'")).toBe("__jk.href= 'a.html'");
    expect(keepNavigation("location.assign('b.html'); window.location.replace('c.html')")).toBe(
      "__jk.assign('b.html'); __jk.replace('c.html')",
    );
    // Reading the address, comparing it, reloading and other names are left alone.
    for (const js of [
      'const q = location.search',
      "if (location.href === 'x') location.reload()",
      'let location = 1',
      "myLocation.href = 'x'",
      "text.replace('a', 'b')",
      'location.hash = "#top"',
    ])
      expect(keepNavigation(js)).toBe(js);
  });

  it('rewrites the page, its scripts and onclick buttons, and adds the storage', () => {
    const html = buildPreview([
      {
        path: 'cart.html',
        content:
          '<html><head></head><body><button onclick="location.href=\'checkout.html\'">Checkout</button><script>function next(){ window.location.href = "pay.html" }</script><script src="app.js"></script></body></html>',
      },
      {
        path: 'app.js',
        content: "document.querySelector('form').onsubmit = () => { location.assign('done.html') }",
      },
    ])!;
    expect(html).toContain('onclick="__jk.href=\'checkout.html\'"');
    expect(html).toContain('__jk.href= "pay.html"');
    expect(html).toContain("__jk.assign('done.html')");
    expect(html).toContain('jkstore:');
    expect(html.indexOf('jkstore:')).toBeLessThan(html.indexOf('<button'));
  });
});
