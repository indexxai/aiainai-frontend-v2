import { describe, expect, it } from 'vitest';
import type { PlanStep } from '@/lib/chat/client';
import { askJackGuide, traitsOf } from './askJack';

const ids = (content: string, plan: PlanStep[] = []) =>
  askJackGuide({ content, plan }).items.map((i) => i.id);

const imageStep = (status: PlanStep['status'] = 'done'): PlanStep => ({
  tool: 'image',
  title: 'Jack in 3D',
  status,
  detail: '2 pictures ready',
  href: '/image/g1',
  imageId: 'g1',
  ratio: '1:1',
  images: [0, 1].map((index) => ({
    index,
    status: 'done' as const,
    url: `/api/images/g1/files/${index}`,
    thumbUrl: `/api/images/g1/files/${index}?variant=thumb`,
    width: 1024,
    height: 1024,
  })),
});

describe('traitsOf', () => {
  it('finds code, tables, lists, dates, links and a question', () => {
    const t = traitsOf(
      [
        'Here you go:',
        '| Plan | Price |',
        '| --- | --- |',
        '| Plus | $20 |',
        '1. Sign up',
        '2. Pick a plan',
        '3. Pay',
        'The launch is on March 3 at 5pm, see https://jackai.si.',
        '```ts\nconst a = 1;\n```',
        'Want me to add more?',
      ].join('\n'),
    );
    expect(t).toMatchObject({ code: true, table: true, steps: 3, dates: true, links: true, question: true });
  });

  it('does not count code as a list or dates', () => {
    const t = traitsOf('```\n- one\n- two\n- three\nmonday()\n```');
    expect(t).toMatchObject({ code: true, steps: 0, dates: false });
  });

  it('spots an email draft', () => {
    expect(traitsOf('**Subject:** Meeting\n\nHi Sara,\n\nCan we meet?\n\nBest,\nAli').email).toBe(true);
    expect(traitsOf('Hi Sara,\n\nThanks for the note.\n\nRegards,\nAli').email).toBe(true);
    expect(traitsOf('Paris is the capital of France.').email).toBe(false);
  });
});

describe('askJackGuide', () => {
  it('suggests picture actions first for pictures', () => {
    const g = askJackGuide({ content: 'Here are your pictures.', plan: [imageStep()] });
    expect(g.items.map((i) => i.id).slice(0, 4)).toEqual([
      'pic-change',
      'pic-more',
      'pic-style',
      'pic-studio',
    ]);
    expect(g.items[0]!.do).toEqual({
      kind: 'change',
      imageId: 'g1',
      index: 0,
      thumbUrl: '/api/images/g1/files/0?variant=thumb',
    });
    expect(g.items[0]!.label).toBe('Change picture 1');
    expect(g.summary).toBe('Jack made 2 pictures. Here’s what you can do next.');
  });

  it('skips pictures that are not ready', () => {
    const s = imageStep('running');
    s.images = (s.images ?? []).map((p) => ({ ...p, status: 'waiting' as const, url: null, thumbUrl: null }));
    expect(ids('Making them…', [s])).not.toContain('pic-change');
  });

  it('offers to open a finished doc', () => {
    const g = askJackGuide({
      content: 'Done — your guide is ready.',
      plan: [{ tool: 'doc', title: 'Guide', status: 'done', detail: 'Written', href: '/docs/d1' }],
    });
    expect(g.items[0]).toMatchObject({ id: 'doc-open', do: { kind: 'open', href: '/docs/d1' } });
    expect(g.summary).toMatch(/^Jack wrote a doc\./);
  });

  it('tells the person when Jack waits for their OK', () => {
    const g = askJackGuide({
      content: 'I drafted it.',
      plan: [
        {
          tool: 'send_email',
          title: 'Email to Sara',
          status: 'waiting',
          detail: 'Needs your OK',
          href: null,
        },
      ],
    });
    expect(g.note).toMatch(/waiting for your OK on “Email to Sara”/);
  });

  it('suggests code help for code', () => {
    const got = ids('Use this:\n```js\nconsole.log(1)\n```');
    expect(got.slice(0, 2)).toEqual(['code-explain', 'code-bugs']);
  });

  it('suggests email help for an email draft, with Send in the box to finish', () => {
    const g = askJackGuide({
      content: 'Subject: Hello\n\nHi Sara,\n\nSee you soon.\n\nBest,\nAli',
      plan: [],
    });
    expect(g.items[0]).toMatchObject({ id: 'mail-send', do: { kind: 'draft', text: 'Send this email to ' } });
    expect(g.summary).toBe('This answer has an email draft. Here’s what you can do next.');
  });

  it('suggests the short version and a doc for a long answer', () => {
    const got = ids(Array.from({ length: 300 }, () => 'word').join(' '));
    expect(got).toEqual(expect.arrayContaining(['long-short', 'long-doc']));
  });

  it('suggests the calendar for dates and checking links', () => {
    const got = ids('The event is next Friday at 7pm. Details: https://example.com/e');
    expect(got).toEqual(expect.arrayContaining(['dates-cal', 'links-check']));
  });

  it('lets the person answer when Jack asked something', () => {
    const g = askJackGuide({ content: 'I can do that. Which city are you flying from?', plan: [] });
    expect(g.items.find((i) => i.id === 'reply')?.do).toEqual({ kind: 'draft', text: '' });
  });

  it('always gives a few, never too many', () => {
    expect(ids('Paris.').length).toBeGreaterThanOrEqual(4);
    const busy = askJackGuide({
      content: `Subject: x\n\nHi A,\n\nok\n\nBest,\nB\n\`\`\`\ncode\n\`\`\`\n| a | b |\n| --- | --- |\n- 1\n- 2\n- 3\nOn Monday https://x.y ${'w '.repeat(300)}`,
      plan: [imageStep()],
    });
    expect(busy.items.length).toBe(6);
    expect(new Set(busy.items.map((i) => i.id)).size).toBe(6);
  });

  it('uses the space’s assistant name', () => {
    const g = askJackGuide({ content: 'Hi', plan: [imageStep()] }, 'Max');
    expect(g.summary).toMatch(/^Max made 2 pictures/);
  });
});
