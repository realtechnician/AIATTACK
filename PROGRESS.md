# Progress

## Done

- **Stage 0:** plan agreed.
- **Stage 1:** engine, fake company, three tools, simulated model, attack 2 (hidden order), manager approval, terminal demo and tests.
- **Stage 2:** the page for attack 2, with the playable chain, approval card, before/after data and explanations.

## Next

- **Stage 3:** the other four attacks and two defences, with every cell of the expected results table tested. Wait for a yes before starting.

## Commands

- `npm install`: download the tools the project needs
- `npm run dev`: open the page while working on it
- `npm run build`: make the finished static site in `dist/`
- `npm run preview`: serve the finished site on this computer
- `npm run demo`: attack 2 in the terminal, without and with the defence
- `npm run demo -- --approve`: also show the manager being fooled
- `npm test`: check types, then run all tests

## How the page works

- `src/ui/view.ts` works out what to show at each step, using only the trace. It has its own tests.
- `src/ui/App.tsx` holds the page's state. The components only draw.
- The page and the engine are type-checked separately, so the engine cannot use browser features by accident.

## Known problems and limits

- The simulated model does not use `get_staff_record` yet. The tool exists but has no test until Stage 3.
- The simulated model understands only a few wordings and whole numbers. It says so when it finds no order.
- The OWASP 2026 IDs are not on screen yet. The cloud session's network blocks genai.owasp.org, so the official page has not been opened.
- On a phone, the page works but the explanation sits far below the chain. The phone layout is part of Stage 4.
- Clicking through the page was checked by hand-written browser runs that are not in the repo. `npm test` does not cover clicks.
