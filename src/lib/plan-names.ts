/**
 * The plans' names on screen differ from the backend's: the backend says Jack Personal (key `pro`)
 * and Jack Plus (key `plus`); people see Jack Plus and Jack Power. Text that comes from the backend
 * (error messages, plan labels, activity and payment lines) goes through this before it is shown.
 */
export function planText(text: string): string;
export function planText(text: string | null | undefined): string | null | undefined;
export function planText(text: string | null | undefined) {
  return text?.replace(/\bJack (Personal|Plus)\b/g, (_, name: string) =>
    name === 'Personal' ? 'Jack Plus' : 'Jack Power',
  );
}
