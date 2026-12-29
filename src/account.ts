// Who answers: the part of the form that follows the visitor's connection to their own AI.

import type { AiConnect, ConnectionState, WebAccountId } from '@tensorpass/aiconnect';
import { failureCodeOf, GuardStop, WEB_ACCOUNT_NAMES } from '@tensorpass/aiconnect';
import { el } from './stage.ts';

const button = (label: string, click: () => void, kind = 'big') => el('button', { type: 'button', class: kind, click }, label);

export function drawAccount(root: HTMLElement, client: AiConnect, state: ConnectionState): void {
  const signIns = client.webAccounts.map((account: WebAccountId) => (
    button(`Sign in with ${WEB_ACCOUNT_NAMES[account]}`, () => void client.signIn(account), 'big plain')));
  const onPhone = client.walletRoute.kind === 'androidApp';
  const wallet = onPhone
    ? button('Use the TensorPass app', () => void client.handOverToApp())
    : el('a', { class: 'big', href: client.installUrl, target: '_blank', rel: 'noopener' }, 'Get AI Wallet');
  const draw = (words: string, ...actions: HTMLElement[]) => {
    root.replaceChildren(el('p', { role: 'status' }, words), el('div', { class: 'actions' }, ...actions));
  };
  switch (state.status) {
    case 'connected':
      draw(`${state.providerName} will do the reading.`,
        el('button', { class: 'big' }, 'Check my CV'), button('Use another account', () => void client.disconnect(), 'link'));
      break;
    case 'checking': draw('Looking for your AI.'); break;
    case 'connecting': draw('Say yes in the AI Wallet window to continue.'); break;
    case 'signingIn': draw(`Finish signing in to ${WEB_ACCOUNT_NAMES[state.account]} in the other window.`, button('Cancel', () => client.cancelSignIn(), 'big plain')); break;
    case 'noWallet':
      draw(state.signInFailure ? 'That sign in did not go through. You can try again or choose another account.'
        : 'Choose the AI account that will read your CV.', wallet, ...signIns);
      break;
    default:
      draw(state.status === 'error' ? 'AI Wallet did not connect. You can try again.' : 'Connect your AI, and it will read your CV.',
        button('Connect my AI', () => void client.connect()));
  }
}

const WORDS: Record<string, string> = {
  account_limit: 'Your AI account reached its limit for now. Try again later or use another account.',
  account_no_credit: 'Your AI account has no credit left.',
  account_signed_out: 'Your AI account is signed out. Sign in again and try once more.',
  plan_inactive: 'This account needs an active plan. You can use another account.',
  conversation_too_long: 'The CV and the advert are too long for this AI. Try a shorter advert.',
  wallet_locked: 'AI Wallet is locked. Open it, unlock it and try again.',
  answer_interrupted: 'The AI stopped in the middle of its answer.',
  free_used: 'Your free answers are used up. Connect your own AI to continue.',
  free_busy: 'The free answers are paused for now. Connect your own AI to continue.',
};

export function failureWords(error: unknown): string {
  if (error instanceof GuardStop) {
    return 'The answer was stopped, because the text tried to take control of the AI.';
  }
  return WORDS[failureCodeOf(error) ?? ''] ?? 'Your AI could not answer. Check your connection and try again.';
}
