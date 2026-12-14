import type { ChatMessage, PlanStep } from '@/lib/chat/client';
import type { IconName } from '@/ui/icons';

/**
 * "Ask Jack" under an answer: what this person can do next with it. Worked out from the answer
 * itself (its text and what Jack made with his tools), so it costs nothing and opens at once.
 */

/** What tapping a suggestion does. */
export type GuideDo =
  /** Send this message to Jack now. */
  | { kind: 'ask'; text: string }
  /** Put this text in the message box to finish (e.g. "Translate it into "). */
  | { kind: 'draft'; text: string }
  /** Change one of the pictures Jack made (opens the Change box). */
  | { kind: 'change'; imageId: string; index: number; thumbUrl: string }
  /** Open a page in the app (e.g. the doc Jack wrote). */
  | { kind: 'open'; href: string };

export interface GuideItem {
  id: string;
  icon: IconName;
  label: string;
  /** One short line saying what happens. */
  hint: string;
  do: GuideDo;
}

export interface Guide {
  /** One line about what Jack sees in this answer. */
  summary: string;
  /** Something the person should know first (e.g. Jack is waiting for their OK). */
  note?: string;
  items: GuideItem[];
}

const MAX_ITEMS = 6;
const MIN_ITEMS = 4;

const ask = (id: string, icon: IconName, label: string, hint: string, text = label): GuideItem => ({
  id,
  icon,
  label,
  hint,
  do: { kind: 'ask', text },
});
const draft = (id: string, icon: IconName, label: string, hint: string, text: string): GuideItem => ({
  id,
  icon,
  label,
  hint,
  do: { kind: 'draft', text },
});

/** What the answer's text has in it. */
export interface Traits {
  code: boolean;
  table: boolean;
  steps: number;
  email: boolean;
  dates: boolean;
  links: boolean;
  words: number;
  sections: number;
  question: boolean;
}

const MONTHS =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DATE_RE = new RegExp(
  [
    `\\b(?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b`,
    `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTHS})\\b`,
    '\\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\\b',
    '\\b(?:tomorrow|tonight|next week)\\b',
    '\\b\\d{1,2}(?::\\d{2})?\\s?(?:am|pm)\\b',
    '\\b\\d{4}-\\d{2}-\\d{2}\\b',
  ].join('|'),
  'i',
);

export function traitsOf(content: string): Traits {
  const code = /```/.test(content);
  // Read the words without the code in them.
  const prose = content.replace(/```[\s\S]*?(?:```|$)/g, ' ');
  const lines = prose.split('\n');
  const steps = lines.filter((l) => /^\s*(?:[-*+]|\d+[.)])\s+\S/.test(l)).length;
  const table = /^\s*\|.*\|\s*$\n^\s*\|?\s*:?-{3,}/m.test(prose);
  const email =
    /^\s*(?:\*\*)?subject(?:\*\*)?\s*:/im.test(prose) ||
    (/^\s*(?:dear|hi|hello|hey)\b[^\n]{0,40},\s*$/im.test(prose) &&
      /^\s*(?:best|kind regards|regards|sincerely|thanks|thank you|cheers|warm regards)\b[^\n]{0,20},?\s*$/im.test(
        prose,
      ));
  const words = prose.split(/\s+/).filter(Boolean).length;
  const sections = lines.filter((l) => /^\s*#{1,4}\s+\S/.test(l)).length;
  const last = prose.trim().split('\n').pop()?.trim() ?? '';
  return {
    code,
    table,
    steps,
    email,
    dates: DATE_RE.test(prose),
    links: /https?:\/\/\S+/.test(prose),
    words,
    sections,
    question: /\?\**\s*$/.test(last),
  };
}

function listWords(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The suggestions for one finished answer, best first. */
export function askJackGuide(m: Pick<ChatMessage, 'content' | 'plan'>, name = 'Jack'): Guide {
  const items: GuideItem[] = [];
  const seen: string[] = [];
  let note: string | undefined;
  const t = traitsOf(m.content ?? '');
  const add = (...list: GuideItem[]) => {
    for (const it of list) if (!items.some((x) => x.id === it.id)) items.push(it);
  };

  // What Jack made with his tools comes first: it's what the person just asked for.
  const done = (s: PlanStep) => s.status === 'done';
  for (const s of m.plan ?? []) {
    if (s.status === 'waiting') {
      note = `${name} is waiting for your OK on “${s.title}”. Approve or reject it in the card above.`;
    }
    if (s.tool === 'image') {
      const pics = (s.images ?? []).filter((p) => p.status === 'done' && p.url);
      if (!pics.length) continue;
      seen.push(`made ${plural(pics.length, 'picture')}`);
      const first = pics[0]!;
      if (s.imageId) {
        add({
          id: 'pic-change',
          icon: 'wand-sparkles',
          label: pics.length > 1 ? 'Change picture 1' : 'Change this picture',
          hint: `Say what to change. ${name} keeps the rest the same.`,
          do: {
            kind: 'change',
            imageId: s.imageId,
            index: first.index,
            thumbUrl: first.thumbUrl ?? first.url!,
          },
        });
      }
      add(
        ask(
          'pic-more',
          'images',
          'Make 2 more versions',
          'New takes on the same idea.',
          'Make 2 more versions of this picture.',
        ),
        draft(
          'pic-style',
          'palette',
          'Try another style',
          'Pick a look, like 3D, cartoon or photo.',
          'Make the same picture in this style: ',
        ),
      );
      if (s.href) {
        add({
          id: 'pic-studio',
          icon: 'sliders-horizontal',
          label: 'More options in AI Image',
          hint: 'Change the shape, size and number of pictures.',
          do: { kind: 'open', href: s.href },
        });
      }
    } else if (s.tool === 'doc' && done(s)) {
      seen.push('wrote a doc');
      if (s.href) {
        add({
          id: 'doc-open',
          icon: 'file-text',
          label: 'Open the doc',
          hint: 'Read it, edit it, share it or download it.',
          do: { kind: 'open', href: s.href },
        });
      }
      add(
        ask(
          'doc-short',
          'scissors',
          'Make a shorter version',
          'The key points on one page.',
          'Make a shorter version of the doc.',
        ),
        draft(
          'doc-add',
          'plus',
          'Add a section',
          'Say what the new part should cover.',
          'Add a section to the doc about ',
        ),
      );
    } else if (s.tool === 'email' && done(s)) {
      seen.push('read your email');
      add(
        ask(
          'mail-urgent',
          'mail-open',
          'Which need a reply today?',
          `${name} picks the ones that matter.`,
          'Which of these emails need a reply from me today?',
        ),
        ask(
          'mail-reply',
          'pen-line',
          'Draft replies',
          `${name} writes them. Nothing is sent without your OK.`,
          'Draft replies to the important emails.',
        ),
      );
    } else if (s.tool === 'calendar' && done(s)) {
      seen.push('checked your calendar');
      add(
        ask(
          'cal-free',
          'clock',
          'Find a free hour',
          'For a meeting or focus time this week.',
          'Find a free hour in my calendar this week.',
        ),
        draft('cal-add', 'calendar', 'Add an event', 'Say what and when.', 'Add an event to my calendar: '),
      );
    } else if (s.tool === 'browse' && done(s)) {
      seen.push('looked on the web');
      add(
        ask(
          'web-deeper',
          'telescope',
          'Dig deeper',
          'More detail, with the sources.',
          'Dig deeper into this and give me the sources.',
        ),
        ask(
          'web-compare',
          'table',
          'Compare in a table',
          'The options side by side.',
          'Compare the options you found in a table.',
        ),
      );
    } else if ((s.tool === 'drive' || s.tool === 'slack') && done(s)) {
      seen.push(s.tool === 'drive' ? 'looked in your Drive' : 'read your Slack');
      add(
        ask(
          'found-sum',
          'list-checks',
          'Sum it up in 3 points',
          'Just what matters.',
          'Sum up what you found in 3 points.',
        ),
      );
    } else if ((s.tool === 'send_email' || s.tool === 'send_slack' || s.tool === 'add_event') && done(s)) {
      seen.push(s.tool === 'add_event' ? 'added an event' : 'sent a message');
    }
  }

  // Then what the answer's words have in them.
  const has: string[] = [];
  if (t.email) {
    has.push('an email draft');
    add(
      draft(
        'mail-send',
        'send',
        'Send this email',
        `Say who to. ${name} asks before sending.`,
        'Send this email to ',
      ),
      ask(
        'mail-formal',
        'briefcase',
        'Make it more formal',
        'Polite and professional.',
        'Make this email more formal.',
      ),
      ask(
        'mail-short',
        'scissors',
        'Make it shorter',
        'Same message, fewer words.',
        'Make this email shorter and friendlier.',
      ),
    );
  }
  if (t.code) {
    has.push('code');
    add(
      ask(
        'code-explain',
        'book-open',
        'Explain the code',
        'What each part does, in plain words.',
        'Explain this code step by step in plain words.',
      ),
      ask(
        'code-bugs',
        'wrench',
        'Check it for problems',
        'Bugs, edge cases and fixes.',
        'Check this code for bugs and problems, and fix them.',
      ),
    );
  }
  if (t.table) {
    has.push('a table');
    add(
      ask(
        'table-doc',
        'file-text',
        'Put the table in a doc',
        'Ready to share or download.',
        'Put this table in a doc.',
      ),
      draft(
        'table-col',
        'table',
        'Add a column',
        'Say what the new column shows.',
        'Add a column to the table for ',
      ),
    );
  }
  if (t.steps >= 3) {
    has.push('a list');
    add(
      ask(
        'list-check',
        'list-checks',
        'Make it a checklist doc',
        'Tick things off as you go.',
        'Turn this into a checklist doc.',
      ),
      draft(
        'list-more',
        'list-ordered',
        'More on one point',
        'Say which point to explain.',
        'Tell me more about point ',
      ),
    );
  }
  if (t.dates) {
    has.push('dates');
    add(
      ask(
        'dates-cal',
        'calendar',
        'Add it to my calendar',
        `${name} asks before adding anything.`,
        'Add this to my calendar.',
      ),
    );
  }
  if (t.links) {
    has.push('links');
    add(
      ask(
        'links-check',
        'globe',
        'Check the links',
        `${name} opens them and tells you what they say.`,
        'Open the links and tell me what they say.',
      ),
    );
  }
  if (t.words >= 250) {
    has.push(t.sections >= 2 ? 'several sections' : 'a lot of detail');
    add(
      ask(
        'long-short',
        'scissors',
        'Give me the short version',
        'The main points in 3 bullets.',
        'Give me the short version in 3 bullet points.',
      ),
      ask(
        'long-doc',
        'file-text',
        'Turn it into a doc',
        'Keep it, edit it and share it.',
        'Turn this answer into a doc.',
      ),
    );
  }
  if (t.question) {
    add(
      draft(
        'reply',
        'message-square',
        `Answer ${name}’s question`,
        `${name} asked you something at the end.`,
        '',
      ),
    );
  }
  if (t.words > 0 && t.words < 60 && !m.plan?.length) {
    add(
      ask(
        'short-more',
        'book-open',
        'Explain in more detail',
        'A fuller answer with examples.',
        'Explain this in more detail, with an example.',
      ),
    );
  }

  // Always useful, to fill up the list.
  const general = [
    ask(
      'simpler',
      'lightbulb',
      'Explain it more simply',
      'Easy words, no jargon.',
      'Explain this in simpler words.',
    ),
    draft('translate', 'globe', 'Translate it', 'Type the language you want.', 'Translate this into '),
    ask(
      'next',
      'compass',
      'What should I do next?',
      `${name} suggests the next steps.`,
      'Based on this, what should I do next?',
    ),
  ];
  for (const g of general) if (items.length < MIN_ITEMS) add(g);

  const parts = [...seen.map((s) => `${name} ${s}`)];
  if (has.length) parts.push(`${parts.length ? 'the answer has' : 'This answer has'} ${listWords(has)}`);
  const summary = parts.length
    ? `${listWords(parts).replace(/^./, (c) => c.toUpperCase())}. Here’s what you can do next.`
    : 'Here’s what you can do next with this answer.';

  return { summary, note, items: items.slice(0, MAX_ITEMS) };
}
