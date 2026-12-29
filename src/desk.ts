// The desk holds one CV and one job advert, and gives the visitor's AI four tools to work on them. Each tool checks
// the claim before the desk accepts it. A refused claim reaches the model as a tool error, so it can try again with
// something true, and reaches the page as an event, so the visitor sees it.

import type { ToolDefinition, ToolSource } from '@tensorpass/aiconnect';
import { holds, invented, plain, saysEnough } from './check.ts';

export interface Line { id: string; text: string; heading: boolean }
export interface Need { id: string; text: string }
export interface Proof { need: string; line: string; quote: string; why: string }
export interface Gap { need: string; why: string; next: string }
export interface Rewrite { line: string; before: string; after: string; why: string }
export interface Refusal { about: 'need' | 'proof' | 'rewrite'; claim: string; reason: string; need?: string; line?: string }

export type DeskEvent =
  | { kind: 'needs'; needs: Need[] }
  | { kind: 'proof'; proof: Proof }
  | { kind: 'gap'; gap: Gap }
  | { kind: 'rewrite'; rewrite: Rewrite }
  | { kind: 'refused'; refusal: Refusal };

export interface Paper { cv: string; advert: string; needs?: string[] }

const MAX_NEEDS = 10;
const MAX_REWRITES = 4;

// Only for the look of the page: a known section title, a Markdown title or a short line in capitals.
const TITLES = /^(?:profile|summary|(?:work )?experience|skills|education|projects|certifications|languages|references)\s*:?$/i;
const isHeading = (text: string) => TITLES.test(text) || /^#+\s/.test(text) || /^[\p{Lu}\s&/]{6,40}$/u.test(text);

/** The CV as numbered lines. Bullets and empty lines go, and the words stay exactly as they were pasted. */
export function linesOf(cv: string): Line[] {
  return cv.split(/\r?\n/)
    .map((text) => text.replace(/^\s*(?:[-*•▪●◦–]\s+)?/, '').trim())
    .filter(Boolean)
    .map((text, index) => ({
      id: `L${index + 1}`,
      text: text.replace(/^#+\s*/, ''),
      heading: isHeading(text),
    }));
}

const text = (description: string) => ({ type: 'string', description });
const tool = (name: string, description: string, properties: Record<string, unknown>): ToolDefinition => ({
  name, description, inputSchema: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false },
});

const LIST_NEEDS = tool('list_requirements',
  `Call this once, first. Copy up to ${MAX_NEEDS} separate requirements out of the job advert, word for word. `
  + 'Pick what a CV can prove, such as experience, skills and results.',
  { requirements: { type: 'array', items: { type: 'string' }, description: 'Each one copied exactly from the advert' } });

const WORK_TOOLS = [
  tool('prove_requirement', 'Show the CV line that proves a requirement. The page refuses a quote that is not in that line.', {
    requirement: text('The id of the requirement, such as R2'),
    line: text('The id of the CV line, such as L7'),
    quote: text('The words of that line that prove it, copied exactly'),
    why: text('One plain sentence on why this proves the requirement'),
  }),
  tool('leave_gap', 'Mark a requirement that no line of the CV proves.', {
    requirement: text('The id of the requirement'),
    why: text('One plain sentence on what is missing'),
    next: text('One honest thing the person can do about it this week'),
  }),
  tool('improve_line', 'Suggest clearer wording for a CV line. The page refuses any number or name that the CV does not hold.', {
    line: text('The id of the CV line'),
    wording: text('The whole line in its new wording'),
    why: text('One plain sentence on what got better'),
  }),
];

export class Desk implements ToolSource {
  readonly lines: Line[];
  needs: Need[] = [];
  readonly proofs = new Map<string, Proof>();
  readonly gaps = new Map<string, Gap>();
  readonly rewrites = new Map<string, Rewrite>();
  readonly refusals: Refusal[] = [];
  private readonly paper: Paper;
  private readonly tell: (event: DeskEvent) => void;

  constructor(paper: Paper, tell: (event: DeskEvent) => void = () => undefined) {
    this.paper = paper;
    this.tell = tell;
    this.lines = linesOf(paper.cv);
    if (paper.needs) {
      this.setNeeds(paper.needs);
    }
  }

  /** What the model reads: the numbered CV and the advert, as two attached files. */
  files(): { name: string; text: string }[] {
    const advert = this.needs.length
      ? this.needs.map(({ id, text: need }) => `${id}: ${need}`).join('\n')
      : this.paper.advert;
    return [
      { name: 'cv.txt', text: this.lines.map(({ id, text: line }) => `${id}: ${line}`).join('\n') },
      { name: 'job-advert.txt', text: advert },
    ];
  }

  unchecked(): Need[] {
    return this.needs.filter(({ id }) => !this.proofs.has(id) && !this.gaps.has(id));
  }

  async listTools(): Promise<ToolDefinition[]> {
    return this.paper.needs ? WORK_TOOLS : [LIST_NEEDS, ...WORK_TOOLS];
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<string> {
    switch (name) {
      case 'list_requirements': return this.listNeeds(args.requirements);
      case 'prove_requirement':
        return this.prove(this.need(args.requirement), this.line(args.line), said(args.quote, 'quote'), said(args.why, 'why'));
      case 'leave_gap': return this.leaveGap(this.need(args.requirement), said(args.why, 'why'), said(args.next, 'next'));
      case 'improve_line': return this.improve(this.line(args.line), said(args.wording, 'wording'), said(args.why, 'why'));
      default: throw new Error(`There is no tool called ${name}.`);
    }
  }

  private setNeeds(texts: string[]): void {
    this.needs = texts.map((need, index) => ({ id: `R${index + 1}`, text: need.trim() }));
    this.tell({ kind: 'needs', needs: this.needs });
  }

  private listNeeds(given: unknown): string {
    if (this.needs.length) {
      throw new Error('The requirements are already listed. Work through them now.');
    }
    const asked = (Array.isArray(given) ? given : []).filter((need): need is string => typeof need === 'string' && !!need.trim());
    const kept: string[] = [];
    for (const need of asked) {
      if (!holds(this.paper.advert, need)) {
        this.refuse({ about: 'need', claim: need, reason: 'These words are not in the job advert.' });
      } else if (kept.length < MAX_NEEDS && !kept.some((other) => plain(other) === plain(need))) {
        kept.push(need);
      }
    }
    if (!kept.length) {
      throw new Error('None of these words are in the advert. Copy each requirement exactly as the advert writes it.');
    }
    this.setNeeds(kept);
    return `Listed. ${this.needs.map(({ id, text: need }) => `${id}: ${need}`).join('\n')}`;
  }

  private prove(need: Need, line: Line, quote: string, why: string): string {
    const refuse = (reason: string, forModel: string): never => {
      this.refuse({ about: 'proof', claim: quote, reason, need: need.id, line: line.id });
      throw new Error(forModel);
    };
    if (!holds(line.text, quote)) {
      const real = this.lines.find((other) => holds(other.text, quote));
      refuse(real ? `These words are in the CV, but not in the line the AI pointed at.` : 'These words are not in the CV.',
        real ? `The quote is in ${real.id}, not in ${line.id}.`
          : `The quote is not in the CV. ${line.id} says: "${line.text}". Quote words that are there, or call leave_gap.`);
    }
    if (!saysEnough(line.text, quote)) {
      refuse('This quote is too short to prove anything.', 'Quote at least three words, so a person can see what they prove.');
    }
    this.settle(need);
    const proof = { need: need.id, line: line.id, quote, why };
    this.proofs.set(need.id, proof);
    this.tell({ kind: 'proof', proof });
    return this.left();
  }

  private leaveGap(need: Need, why: string, next: string): string {
    this.settle(need);
    const gap = { need: need.id, why, next };
    this.gaps.set(need.id, gap);
    this.tell({ kind: 'gap', gap });
    return this.left();
  }

  private improve(line: Line, after: string, why: string): string {
    if (this.rewrites.size >= MAX_REWRITES || this.rewrites.has(line.id)) {
      throw new Error(`One new wording for each line, and ${MAX_REWRITES} in all.`);
    }
    const added = invented(line.text, this.lines.map((other) => other.text).join('\n'), after);
    if (added) {
      this.refuse({ about: 'rewrite', claim: after, line: line.id, reason: added.kind === 'number'
        ? `The CV line never mentions the number “${added.value}”.` : `The CV never mentions “${added.value}”.` });
      throw new Error(`"${added.value}" is not in ${added.kind === 'number' ? line.id : 'the CV'}. Reword the line with only what the CV says.`);
    }
    if (plain(after) === plain(line.text)) {
      throw new Error('This wording is the same as the line.');
    }
    const rewrite = { line: line.id, before: line.text, after, why };
    this.rewrites.set(line.id, rewrite);
    this.tell({ kind: 'rewrite', rewrite });
    return 'Accepted.';
  }

  private settle({ id }: Need): void {
    if (this.proofs.has(id) || this.gaps.has(id)) {
      throw new Error(`${id} is already settled. ${this.left()}`);
    }
  }

  private left(): string {
    const ids = this.unchecked().map(({ id }) => id);
    return ids.length ? `Accepted. Still to check: ${ids.join(', ')}.` : 'Accepted. Every requirement is checked.';
  }

  private refuse(refusal: Refusal): void {
    this.refusals.push(refusal);
    this.tell({ kind: 'refused', refusal });
  }

  private need(id: unknown): Need {
    const need = this.needs.find((other) => other.id === id);
    if (!need) {
      throw new Error(`There is no requirement ${String(id)}. The ids are ${this.needs.map((other) => other.id).join(', ') || 'not listed yet'}.`);
    }
    return need;
  }

  private line(id: unknown): Line {
    const line = this.lines.find((other) => other.id === id);
    if (!line) {
      throw new Error(`There is no CV line ${String(id)}. The ids go from L1 to L${this.lines.length}.`);
    }
    return line;
  }
}

function said(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`The field ${field} is empty.`);
  }
  return value.trim();
}
