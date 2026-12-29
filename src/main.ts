import '@fontsource/dela-gothic-one/latin-400.css';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './style.css';
import { AiConnect, answeringState } from '@tensorpass/aiconnect';
import type { ProviderSession } from '@tensorpass/aiconnect';
import { drawAccount, failureWords } from './account.ts';
import { ask } from './ask.ts';
import { Desk } from './desk.ts';
import type { Paper } from './desk.ts';
import { EXAMPLE, exampleSession } from './example.ts';
import { drawResult } from './result.ts';
import { el, Stage } from './stage.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const settings = (globalThis as { LINE_BY_LINE?: { siteKey?: string } }).LINE_BY_LINE;
const client = new AiConnect({ siteKey: settings?.siteKey || undefined });

const stage = new Stage($('stage'));
const actions = $('actions');
const result = $('result');
const ownForm = $('own-form');
const ownCv = $<HTMLTextAreaElement>('own-cv');
const ownAdvert = $<HTMLTextAreaElement>('own-advert');
let running: AbortController | null = null;
let offered: boolean | null = null;

interface Run { paper: Paper; title: string; session: ProviderSession; start: string; own: boolean }

async function check({ paper, title, session, start, own }: Run): Promise<void> {
  running?.abort();
  const abort = new AbortController();
  running = abort;
  result.hidden = true;
  ownForm.hidden = true;
  const desk = new Desk(paper, (event) => stage.play(event));
  stage.show(desk.lines, title);
  stage.list(desk.needs);
  drawActions(true);
  stage.start(start);
  let answer = '';
  let failure = '';
  try {
    answer = await ask({ desk, session, signal: abort.signal });
  } catch (error) {
    failure = failureWords(error);
  }
  await stage.settled();
  if (running !== abort) {
    return;
  }
  running = null;
  stage.end();
  drawActions(false);
  // An answer that failed part of the way still leaves the lines it checked, so the result keeps them.
  if (abort.signal.aborted || !desk.proofs.size && !desk.gaps.size) {
    stage.say(abort.signal.aborted ? 'Stopped.' : failure || 'The AI ended without checking anything. Try again or use another account.', 'bad');
    ownForm.hidden = !own;
    return;
  }
  drawResult(result, { desk, answer: failure || answer, own, onReword: (line, words) => stage.reword(line, words), again: openOwn });
  result.focus({ preventScroll: true });
  result.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function watchExample(): void {
  void check({ paper: EXAMPLE, title: EXAMPLE.job, session: exampleSession(), own: false,
    start: 'This is a written example, so no AI is answering. The checks are real.' });
}

function runLive(): void {
  const answering = answeringState(client.state);
  if (answering) {
    void check({ paper: EXAMPLE, title: EXAMPLE.job, session: answering.session, own: false,
      start: answering.model === 'free' ? 'A live AI is reading the example CV, through TensorPass’s free answers.'
        : `${answering.providerName} is reading the example CV.` });
  }
}

function openOwn(): void {
  ownForm.hidden = false;
  ownForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  ownCv.focus({ preventScroll: true });
}

function drawActions(busy: boolean): void {
  if (busy) {
    actions.replaceChildren(el('button', { type: 'button', class: 'big plain', click: () => { running?.abort(); stage.stop(); } }, 'Stop'));
    return;
  }
  actions.replaceChildren(...[
    el('button', { type: 'button', class: 'big', click: watchExample }, 'Watch an example'),
    // The free answers may train a model, so the page offers them for the invented CV and never for a real one.
    answeringState(client.state) ? el('button', { type: 'button', class: 'big plain', click: runLive }, 'Run it with a live AI') : null,
    el('button', { type: 'button', class: 'big plain', click: openOwn }, 'Check my own CV'),
  ].filter((button) => button !== null));
}

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  // A real CV goes to a connected account only, never to the free answers.
  if (client.state.status === 'connected') {
    void check({ paper: { cv: ownCv.value, advert: ownAdvert.value }, title: 'What the job asks for', session: client.state.session,
      own: true, start: `${client.state.providerName} is reading the job advert.` });
  }
});
$('to-own').addEventListener('click', openOwn);

const follow = () => {
  drawAccount($('who'), client, client.state);
  // Drawn again only when the choice changes, so a tap or the focus on a button is never lost.
  const live = answeringState(client.state) !== null;
  if (!running && live !== offered) {
    drawActions(false);
  }
  offered = live;
};
client.subscribe(follow);
follow();

const first = new Desk(EXAMPLE);
stage.show(first.lines, EXAMPLE.job);
stage.list(first.needs);
