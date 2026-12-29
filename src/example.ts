// The example: an invented person, an invented job, and answers written by hand. The answers go through the same
// conversation loop, tools and checks as a real AI's, including the two claims that the page refuses.

import type { ChatResponse, ProviderSession, ToolCall } from '@tensorpass/aiconnect';
import type { Paper } from './desk.ts';

export const EXAMPLE: Paper & { person: string; job: string } = {
  person: 'Ibinabo Tamuno',
  job: 'Customer Support Specialist',
  cv: `Ibinabo Tamuno
Customer support agent with three years in online retail
Experience
Support Agent, Mangrove Stores, 2023 to 2026
Answered 55 customer emails and chats a day on Zendesk
Noticed that one in five refund requests came from the same size chart and got it corrected
Wrote 14 help articles that customers still use
Showed two new colleagues how to handle refunds
Front Desk Assistant, Creekside Hotel, 2021 to 2023
Handled bookings and complaints by phone and WhatsApp
Skills
Zendesk, Google Sheets, Excel, WhatsApp Business`,
  advert: '',
  needs: [
    'Two or more years of customer support',
    'Has answered at least 40 customers a day',
    'Finds what keeps going wrong and gets it fixed',
    'Has written help articles or guides',
    'Has used Zendesk or a similar help desk',
    'Has trained or led other support agents',
    'Can pull simple reports with SQL',
  ],
};

type Call = [name: string, args: Record<string, unknown>];
const prove = (requirement: string, line: string, quote: string, why: string): Call => (
  ['prove_requirement', { requirement, line, quote, why }]
);

const STEPS: Call[][] = [
  [
    prove('R1', 'L2', 'three years in online retail', 'Three years is more than the two they ask for.'),
    prove('R2', 'L5', 'Answered 55 customer emails and chats a day', 'That is 15 more a day than they need.'),
    prove('R3', 'L6', 'one in five refund requests came from the same size chart and got it corrected',
      'She found the cause of a repeated complaint and had it fixed.'),
    prove('R6', 'L8', 'Led a team of 12 support agents', 'She has led other agents.'),
  ],
  [
    prove('R6', 'L8', 'Showed two new colleagues how to handle refunds', 'She has trained people, on a small scale.'),
    prove('R4', 'L7', 'Wrote 14 help articles that customers still use', 'This is exactly what they ask for.'),
    prove('R5', 'L12', 'Zendesk', 'The same tool is named in the advert.'),
    ['leave_gap', { requirement: 'R7', why: 'The CV mentions Google Sheets and Excel, but not SQL.',
      next: 'Take a free beginner SQL course and pull one small report you can show them.' }],
  ],
  [
    ['improve_line', { line: 'L5', wording: 'Answered 55 customer emails and chats a day on Zendesk with 98% satisfaction',
      why: 'It adds a result.' }],
    ['improve_line', { line: 'L10', wording: 'Answered hotel guests by phone and WhatsApp, and settled their complaints',
      why: 'It shows that hotel work was customer support too.' }],
  ],
  [
    ['improve_line', { line: 'L8', wording: 'Trained two new colleagues to handle refunds',
      why: '“Trained” is the word the advert uses.' }],
  ],
];

const CLOSING = 'This is a strong CV for the job. Six of the seven requirements have real proof, and SQL is the one to work on.';

export function exampleSession(): ProviderSession {
  let step = 0;
  return {
    providerId: 'example',
    model: 'example',
    chat: async ({ onText }): Promise<ChatResponse> => {
      const calls = STEPS[step];
      step += 1;
      if (!calls) {
        onText?.(CLOSING);
        return { message: { role: 'assistant', content: CLOSING }, finishReason: 'stop', model: 'example' };
      }
      const toolCalls = calls.map(([name, args], index): ToolCall => ({ id: `example-${step}-${index}`, name, arguments: args }));
      return { message: { role: 'assistant', content: '', toolCalls }, finishReason: 'toolCalls', model: 'example' };
    },
  };
}
