// The two sheets and what moves between them. Events arrive as fast as the AI works, and the stage plays them one at a
// time, so a person can follow each line from the CV to the requirement it proves.

import type { DeskEvent, Line, Need } from './desk.ts';

type Child = Node | string | null | false | undefined;

export function el(tag: string, props: Record<string, string | boolean | (() => void)> = {}, ...children: Child[]): HTMLElement {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (typeof value === 'function') {
      node.addEventListener(name, value);
    } else if (value !== false) {
      node.setAttribute(name, value === true ? '' : value);
    }
  }
  node.append(...children.filter((child): child is Node | string => Boolean(child)));
  return node;
}

export const COLOURS = ['tangerine', 'sun', 'rose', 'mint', 'lilac', 'sand'];
const colourOf = (id: string) => COLOURS[(Number(id.slice(1)) - 1) % COLOURS.length];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

// Scrolls inside the sheet alone. `scrollIntoView` would move the whole page as well.
function bring(sheet: HTMLElement, item: HTMLElement): Promise<void> {
  if (sheet.scrollHeight <= sheet.clientHeight + 2) {
    return Promise.resolve();
  }
  const top = item.offsetTop - (sheet.clientHeight - item.offsetHeight) / 2;
  const target = Math.max(0, Math.min(top, sheet.scrollHeight - sheet.clientHeight));
  if (Math.abs(sheet.scrollTop - target) < 4) {
    return Promise.resolve();
  }
  sheet.scrollTo({ top: target, behavior: calm.matches ? 'auto' : 'smooth' });
  return wait(calm.matches ? 0 : 380);
}

export class Stage {
  private readonly cv: HTMLElement;
  private readonly board: HTMLElement;
  private readonly says: HTMLElement;
  private readonly root: HTMLElement;
  private queue: Promise<void> = Promise.resolve();
  private run = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    this.cv = root.querySelector<HTMLElement>('#cv')!;
    this.board = root.querySelector<HTMLElement>('#board')!;
    this.says = root.querySelector<HTMLElement>('#says')!;
  }

  show(lines: Line[], title: string): void {
    this.run += 1;
    this.queue = Promise.resolve();
    document.querySelectorAll('.strip.flying').forEach((strip) => strip.remove());
    this.root.classList.remove('running', 'done');
    this.cv.replaceChildren(...lines.map((line, index) => (
      el('p', { id: line.id, class: index === 0 ? 'name' : line.heading ? 'heading' : 'line' }, el('span', {}, line.text)))));
    this.board.replaceChildren(el('h2', {}, title), el('ol', {}));
    this.cv.scrollTop = 0;
    this.board.scrollTop = 0;
    this.say('');
  }

  list(needs: Need[]): void {
    this.board.querySelector('ol')!.replaceChildren(...needs.map((need, index) => (
      el('li', { id: need.id, style: `--i:${index}` }, el('p', { class: 'need' }, need.text), el('div', { class: 'slot' })))));
  }

  say(words: string, tone = ''): void {
    this.says.textContent = words;
    this.says.dataset.tone = tone;
  }

  start(words: string): void {
    this.root.classList.add('running');
    this.root.classList.remove('done');
    this.say(words);
    this.cv.classList.add('reading');
    this.root.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
  }

  end(): void {
    this.cv.classList.remove('reading');
    this.root.classList.remove('running');
    this.root.classList.add('done');
    this.says.textContent = '';
  }

  /** Puts an event in the queue. A new run, or `stop`, drops what is still waiting. */
  play(event: DeskEvent): void {
    const run = this.run;
    this.queue = this.queue.then(() => (run === this.run ? this.act(event) : undefined));
  }

  settled(): Promise<void> {
    return this.queue;
  }

  stop(): void {
    this.run += 1;
    document.querySelectorAll('.strip.flying').forEach((strip) => strip.remove());
  }

  private async act(event: DeskEvent): Promise<void> {
    this.cv.classList.remove('reading');
    switch (event.kind) {
      case 'needs':
        this.list(event.needs);
        this.say(`The job asks for ${event.needs.length} things that a CV can prove.`);
        await wait(700);
        return;
      case 'proof': {
        const { need, line, quote } = event.proof;
        this.say(`The AI matched “${quote}” to requirement ${need.slice(1)}. The words are in the CV.`, 'good');
        await this.fly(line, need, quote, true);
        return;
      }
      case 'gap': {
        const slot = this.slot(event.gap.need);
        await bring(this.board, slot.parentElement!);
        this.say(`Nothing in the CV proves requirement ${event.gap.need.slice(1)}.`);
        slot.classList.add('gap');
        slot.replaceChildren(el('span', {}, 'Nothing in the CV proves this yet'));
        await wait(1100);
        return;
      }
      case 'rewrite': {
        const line = this.cv.querySelector<HTMLElement>(`#${event.rewrite.line}`)!;
        await bring(this.cv, line);
        this.say('The AI found clearer wording for this line.');
        line.classList.add('reworded');
        await wait(900);
        return;
      }
      case 'refused': {
        const { refusal } = event;
        if (refusal.about === 'proof' && refusal.need && refusal.line) {
          this.say(`Refused. The AI said “${refusal.claim}”. ${refusal.reason}`, 'bad');
          await this.fly(refusal.line, refusal.need, refusal.claim, false);
        } else if (refusal.about === 'rewrite' && refusal.line) {
          const line = this.cv.querySelector<HTMLElement>(`#${refusal.line}`)!;
          await bring(this.cv, line);
          this.say(`Refused. The AI wrote “${refusal.claim}”. ${refusal.reason}`, 'bad');
          line.animate([{ transform: 'none' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(7px)' }, { transform: 'none' }],
            { duration: calm.matches ? 0 : 260, iterations: 2 });
          await wait(2300);
        }
      }
    }
  }

  private slot(need: string): HTMLElement {
    return this.board.querySelector<HTMLElement>(`#${need} .slot`)!;
  }

  // Lifts a copy of the quote off the CV and drops it in the slot. A refused one hangs there, shakes and falls.
  private async fly(lineId: string, needId: string, quote: string, accepted: boolean): Promise<void> {
    const line = this.cv.querySelector<HTMLElement>(`#${lineId}`)!;
    const slot = this.slot(needId);
    const colour = accepted ? colourOf(needId) : 'false';
    await Promise.all([bring(this.cv, line), bring(this.board, slot.parentElement!)]);
    const landed = el('div', { class: 'strip', 'data-colour': colour }, quote);
    slot.classList.add('open');
    slot.replaceChildren(landed);
    if (!calm.matches) {
      landed.style.visibility = 'hidden';
      const to = landed.getBoundingClientRect();
      const from = line.querySelector('span')!.getBoundingClientRect();
      const strip = landed.cloneNode(true) as HTMLElement;
      strip.classList.add('flying');
      strip.setAttribute('aria-hidden', 'true');
      strip.style.cssText = `left:${to.left}px;top:${to.top}px;width:${to.width}px`;
      document.body.append(strip);
      const away = `translate(${from.left - to.left}px, ${from.top - to.top}px)`;
      const middle = `translate(${(from.left - to.left) * 0.45}px, ${(from.top - to.top) * 0.45 - 34}px)`;
      await strip.animate([
        { transform: `${away} rotate(0deg) scale(.98)`, opacity: 0, offset: 0 },
        { transform: `${away} rotate(-1.5deg) scale(1.03)`, opacity: 1, offset: 0.24 },
        { transform: `${middle} rotate(3deg) scale(1.06)`, opacity: 1, offset: 0.66 },
        { transform: 'none', opacity: 1, offset: 1 },
      ], { duration: 980, easing: 'cubic-bezier(.45,.05,.2,1)' }).finished.catch(() => undefined);
      strip.remove();
      landed.style.visibility = '';
    }
    if (accepted) {
      line.classList.add('used');
      line.dataset.colour ??= colour;
      line.append(el('b', { 'data-colour': colour, 'aria-label': `Matched to requirement ${needId.slice(1)}` }, needId.slice(1)));
      await wait(850);
      return;
    }
    landed.animate([{ transform: 'none' }, { transform: 'translateX(-8px) rotate(-1deg)' }, { transform: 'translateX(8px) rotate(1deg)' }, { transform: 'none' }],
      { duration: calm.matches ? 0 : 240, iterations: 3 });
    await wait(1900);
    if (!calm.matches) {
      await landed.animate([
        { transform: 'none', opacity: 1 }, { transform: 'rotate(9deg) translateY(20px)', opacity: 1, offset: 0.35 },
        { transform: 'rotate(24deg) translateY(260px)', opacity: 0 },
      ], { duration: 620, easing: 'cubic-bezier(.5,0,.9,.5)' }).finished.catch(() => undefined);
    }
    slot.classList.remove('open');
    slot.replaceChildren();
  }

  reword(lineId: string, words: string): void {
    this.cv.querySelector(`#${lineId} span`)!.textContent = words;
  }
}
