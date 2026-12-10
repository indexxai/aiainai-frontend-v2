/** Jack's latest thought as one short line: the last heading he wrote, else his last sentence. */
export function thoughtLine(text: string): string {
  const headings = [...text.matchAll(/\*\*([^*\n]{3,80})\*\*/g)].map((m) => m[1]!.trim());
  if (headings.length) return headings.at(-1)!;
  const plain = text
    .replace(/[*#`_>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const sentences = plain.split(/(?<=[.!?])\s+/).filter((x) => x.length > 12);
  // The last sentence may still be arriving: show the one before it while it does.
  const done = /[.!?]$/.test(plain) ? sentences.at(-1) : sentences.at(-2);
  const line = done ?? '';
  return line.length > 140 ? `${line.slice(0, 137)}…` : line;
}
