// What the check found: the count, the gaps with their next step, the new wordings to accept, and every claim the page
// refused, so the person sees where their AI was wrong.

import type { Desk } from './desk.ts';
import { el } from './stage.ts';

interface ResultOptions { desk: Desk; answer: string; own: boolean; onReword: (line: string, words: string) => void; again: () => void }

export function drawResult(root: HTMLElement, { desk, answer, own, onReword, again }: ResultOptions): void {
  const cv = new Map(desk.lines.map(({ id, text }) => [id, text]));
  const need = (id?: string) => desk.needs.find((other) => other.id === id)?.text ?? '';
  const copy = el('button', { type: 'button', class: 'big', click: async () => {
    try {
      await navigator.clipboard.writeText([...cv.values()].join('\n'));
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Your browser blocked copying';
    }
  } }, own ? 'Copy my new CV' : 'Copy the new CV');

  const wording = [...desk.rewrites.values()].map((rewrite) => {
    const use = el('button', { type: 'button', 'aria-pressed': 'false', click: () => {
      const using = use.getAttribute('aria-pressed') !== 'true';
      use.setAttribute('aria-pressed', String(using));
      use.textContent = using ? 'Using this wording' : 'Use this wording';
      const words = using ? rewrite.after : rewrite.before;
      cv.set(rewrite.line, words);
      onReword(rewrite.line, words);
    } }, 'Use this wording');
    return el('li', {}, el('p', { class: 'before' }, rewrite.before), el('p', { class: 'after' }, rewrite.after),
      el('p', { class: 'why' }, rewrite.why), use);
  });
  const gaps = [...desk.gaps.values()].map((gap) => (
    el('li', {}, el('h4', {}, need(gap.need)), el('p', {}, gap.why), el('p', { class: 'next' }, gap.next))));
  const missed = desk.unchecked().map(({ text }) => (
    el('li', {}, el('h4', {}, text), el('p', {}, 'The AI stopped before it checked this one.'))));
  const refused = desk.refusals.map(({ claim, reason }) => el('li', {}, el('q', {}, claim), el('p', {}, reason)));
  const block = (title: string, items: HTMLElement[], kind: string, empty: string) => (
    el('div', { class: `block ${kind}` }, el('h3', {}, title), items.length ? el('ul', {}, ...items) : el('p', {}, empty)));

  root.replaceChildren(
    el('div', { class: 'total' },
      el('p', { class: 'count' }, el('strong', {}, `${desk.proofs.size} of ${desk.needs.length}`), ' requirements have proof in the CV'),
      el('div', {}, answer ? el('p', { class: 'answer' }, answer) : null,
        el('div', { class: 'actions' }, own && wording.length ? copy : null,
          el('button', { type: 'button', class: own ? 'big plain' : 'big', click: again }, own ? 'Check another job' : 'Now check my own CV')))),
    el('div', { class: 'blocks' },
      block('Still missing', [...gaps, ...missed], 'gaps', 'Nothing. Every requirement has proof.'),
      block('Clearer wording', wording, 'wording', 'The AI suggested no new wording.'),
      block('Claims this page refused', refused, 'refused', 'None. Every claim the AI made was in the CV.')),
  );
  root.hidden = false;
}
