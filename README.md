# Line by Line

**[Open the live page](https://jorrrdann.github.io/line-by-line/)**

Your own AI checks your CV against a job advert, one line at a time. Then the page checks your AI: a match counts only when its words are really in your CV.

Built with [TensorPass AI Connect](https://github.com/tensorpass/aiconnect).

## Why I built it

I run Paid Task Board, which helps people in Nigeria prepare for online work and apply for it. An AI that helps with a CV can invent things, such as a team you never led or a result you never had. The applicant is the one who pays for that in the interview.

AI Connect suits this problem for two reasons. A CV is private, so it should go to the account its owner already trusts. A free tool for job seekers also cannot pay for every answer.

## What happens

1. The AI copies the requirements out of the advert. The page refuses any that the advert does not contain.
2. For each requirement, the AI points at a CV line and quotes it, or leaves a gap with one thing to do about it.
3. The page looks for the quote in that line. When it is there, the line moves to the requirement. When it is not, the visitor sees the claim refused, and the AI gets a tool error and can correct itself.
4. The AI suggests clearer wording. The page refuses a wording that adds a number the line does not hold, or a name the CV does not hold.

The page can confirm that words are in the CV. It cannot know that they are true, or that they satisfy an employer. The page tells the visitor this.

## How it uses AI Connect

| Part | Where |
| --- | --- |
| `AiConnect` for the connection, with the page's own interface | `src/account.ts` |
| `runConversation` with the page as the `ToolSource` | `src/ask.ts`, `src/desk.ts` |
| `createChatGuard`, with the CV and the advert sent as attached text files | `src/ask.ts` |
| Tool errors that send a false claim back to the model | `src/desk.ts`, `src/check.ts` |
| A written `ProviderSession`, so the example runs through the same loop and checks with no account | `src/example.ts` |

Free answers may be used to train models, as the AI Connect README says. So the page offers them for the invented CV only, and a visitor's own CV goes only to an account they connected.

## Run it

You need Node.js 22.18 or later.

```bash
npm install
npm test
npm run dev
```

`npm run build` writes the page to `docs/`, which GitHub Pages can serve. Put the site key of your domain in `docs/config.js`, and in `public/config.js` so the next build keeps it.

## What was tested

- 9 automated tests cover the quote check, the invented number and name check, the correction of a false claim, and the full example through `runConversation`.
- In Chrome at 390 and 1440 pixels wide: the example, a pasted CV and advert, an account that reached its limit, the Stop button and reduced motion.
- On an Android phone, on the live page: the example CV with a live AI, through TensorPass's free answers. It matched five of the seven requirements, and it corrected a quote that the page refused.
- The runs with a pasted CV used a stand-in for AI Wallet that follows its page interface. A run with a visitor's own connected account still has to be done.

## AI models

Claude Opus 5.6: wrote the code, the tests, the design and this file, under Jordan's direction.

MIT License. AI Connect is Apache 2.0. The fonts Dela Gothic One and Atkinson Hyperlegible Next are under the SIL Open Font License.
