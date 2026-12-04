import type { AppKind } from './kinds';

/** Where the person is, so the bunny can say what to do next. */
export type Stage = 'describe' | 'plan' | 'building' | 'ready' | 'full';

export interface Guide {
  head: string;
  steps: string[];
  foot?: string;
}

/** The "What's next?" help for each step: short, plain, one action at a time. */
export function guideFor(stage: Stage, kind: AppKind): Guide {
  const noun = kind === 'mobile' ? 'app' : 'website';
  switch (stage) {
    case 'describe':
      return {
        head: 'Here is how it works',
        steps: [
          `Write what you want, or tap the mic and say it. A few words is enough.`,
          `Jack turns it into a simple plan in plain words, so you can check it.`,
          `Press “Looks good, build it” and watch your ${noun} appear.`,
        ],
      };
    case 'plan':
      return {
        head: `Almost ready to build your ${noun}`,
        steps: [
          'Read the plan. Is it what you pictured?',
          'Want something different? Press “Change something” and tell Jack in your own words.',
          'Happy? Press “Looks good, build it”.',
        ],
        foot: 'You can change anything later, even after it is built.',
      };
    case 'building':
      return {
        head: 'Jack is building it',
        steps: [
          `You can see your ${noun} take shape on the right.`,
          'It takes a minute or two. You can leave this page; Jack keeps going.',
          'Changed your mind? Press Stop. What is finished is kept.',
        ],
      };
    case 'full':
      return {
        head: kind === 'mobile' ? 'Try it like a real phone' : 'Check it like a visitor',
        steps: [
          'Click around: every button should do something.',
          kind === 'mobile' ? 'Tap the tabs at the bottom.' : 'Try the phone, tablet and computer sizes.',
          'Press “Back to editing” to ask Jack for changes.',
        ],
      };
    default:
      return {
        head: `Your ${noun} is ready. What now?`,
        steps: [
          kind === 'mobile'
            ? 'Tap through it in the phone preview.'
            : 'Look it over. Try the phone size too.',
          'Want a change? Type it in plain words, like “make the title bigger”.',
          'Press “See it full screen” to check it like a visitor.',
        ],
        foot: 'Your files are always safe with Jack. Press Download .zip any time to keep a copy.',
      };
  }
}
