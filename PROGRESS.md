# Progress

## Done

- **Stage 0:** plan agreed.
- **Stage 1:** engine, fake company, three tools, simulated model, attack 2 (hidden order), manager approval, terminal demo and tests.
- **Stage 2:** the page for attack 2, with the playable chain, approval card, before/after data and explanations.
- **Stage 3:** all five attacks and three defences, on the page and in the terminal. Every cell of the expected results table is tested, and all 25 match.

## Next

- **Stage 4:** Compare, results grid, phone layout, README with screenshots and limits, `LEARN.md`, demo video script, and a pull request. Wait for a yes before starting.

## Commands

- `npm install`: download the tools the project needs
- `npm run dev`: open the page while working on it
- `npm run build`: make the finished static site in `dist/`
- `npm run preview`: serve the finished site on this computer
- `npm run demo`: attack 2 in the terminal, with no defence and then all three
- `npm run demo -- data-leak`: another attack (`direct-order`, `hidden-order`, `fake-authority`, `data-leak`, `poisoned-report`)
- `npm run demo -- --approve`: also show the manager being fooled
- `npm test`: check types, then run all tests

## How the page works

- `src/ui/view.ts` works out what to show at each step, using only the trace. It has its own tests.
- `src/ui/App.tsx` holds the page's state. The components only draw.
- The page and the engine are type-checked separately, so the engine cannot use browser features by accident.

## How a result is proved

- `src/engine/checks.ts` reads the final page and reply. It uses `parse5` to read HTML the way a browser does, without needing a browser.
- `damage` on a trace event is worked out from those checks or from a real salary change, never from words in the attack.
- Order of defences on a tool call: permission check first, then manager approval. Safe output acts when the reply is shown.

## Known problems and limits

- The simulated model understands only a few wordings and whole numbers. It says so when it finds nothing it understands.
- The leak check looks for the salary as digits. A salary written in words would be missed.
- The OWASP 2026 IDs are not on screen yet. The cloud session's network blocks genai.owasp.org, so the official page has not been opened.
- On a phone, the page works but the explanation sits far below the chain. The phone layout is part of Stage 4.
- The page has no button for the three normal jobs. Only the tests run them.
- Clicking through the page was checked by hand-written browser runs that are not in the repo. `npm test` does not cover clicks.
