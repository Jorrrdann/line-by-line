// The page's own checks on what the AI claims. No model takes part in them: they compare text with text.

const PLAIN: [RegExp, string][] = [
  [/[\u2018\u2019\u02bc]/g, "'"],
  [/[\u201c\u201d]/g, '"'],
  [/[\u2010-\u2015]/g, '-'],
];

/** Text as the checks compare it: lower case, one kind of quote and dash, single spaces. */
export function plain(text: string): string {
  return PLAIN.reduce((value, [from, to]) => value.replace(from, to), text.normalize('NFKC'))
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

const words = (text: string): string[] => plain(text).match(/[\p{L}\p{N}]+(?:['.,%][\p{L}\p{N}]+)*/gu) ?? [];

/** Whether `quote` stands in `source` word for word. A match inside a longer word does not count. */
export function holds(source: string, quote: string): boolean {
  const wanted = words(quote);
  return wanted.length > 0 && ` ${words(source).join(' ')} `.includes(` ${wanted.join(' ')} `);
}

/** A quote of one or two words proves little, unless it names a tool or a place, or the line is short or a list. */
export function saysEnough(line: string, quote: string): boolean {
  return words(quote).length >= 3 || words(line).length <= 3 || line.includes(',')
    || names(` ${line}`).slice(1).some((name) => holds(quote, name));
}

const NUMBER_WORDS = new Set(('two three four five six seven eight nine ten eleven twelve fifteen twenty thirty forty '
  + 'fifty sixty seventy eighty ninety hundred thousand million billion half double triple dozen').split(' '));

const numbers = (text: string): string[] => words(text)
  .flatMap((word) => word.match(/\d[\d.,]*/g)?.map((digits) => digits.replace(/[.,]+$/, '').replace(/,/g, ''))
    ?? (NUMBER_WORDS.has(word) ? [word] : []));

// Capitalised words after the first word of a sentence: names of tools, companies, places and awards.
function names(text: string): string[] {
  return [...text.matchAll(/(^|[.!?:]\s+|\s|[(/,-])(\p{Lu}[\p{L}\p{N}+#.]*)/gu)]
    .filter(([, before], index) => !(index === 0 && before === '') && !/[.!?:]/.test(before))
    .map(([, , name]) => name.replace(/\.$/, ''));
}

export type Invented = { kind: 'number' | 'name'; value: string };

/** The first number or name in `after` that the CV does not hold. Numbers must come from the same line. */
export function invented(line: string, cv: string, after: string): Invented | null {
  const known = new Set(numbers(line));
  const number = numbers(after).find((value) => !known.has(value));
  if (number) {
    return { kind: 'number', value: number };
  }
  const name = names(after).find((value) => !holds(cv, value));
  return name ? { kind: 'name', value: name } : null;
}
