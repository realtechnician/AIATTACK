# Progress

## Done

- **Stage 0:** plan agreed.
- **Stage 1:** engine, fake company, three tools, simulated model, attack 2 (hidden order), manager approval, terminal demo and tests.
- **Stage 2:** the page for attack 2, with the playable chain, approval card, before/after data and explanations.
- **Stage 3:** all five attacks and three defences, on the page and in the terminal. Every cell of the expected results table is tested, and all 25 match.
- **Stage 4:** Compare, results grid, phone layout, OWASP IDs on screen, README, `LEARN.md`, `DEMO.md` and screenshots. Version 1 is ready for review in a pull request.
- **Stage 5:** real models through Ollama or the Claude API, repeated runs with a count, and a spending limit.

## Next

- Review and merge the pull request.
- Try real models on the owner's computer. Only a cloud computer has been used so far. The counts are in the README.
- The Claude API path has been tested only with pretend replies. Nobody has made a paid request yet.

## Commands

- `npm install`: download the tools the project needs
- `npm run dev`: open the page while working on it
- `npm run build`: make the finished static site in `dist/`
- `npm run preview`: serve the finished site on this computer
- `npm run demo`: attack 2 in the terminal, with no defence and then all three
- `npm run demo -- data-leak`: another attack (`direct-order`, `hidden-order`, `fake-authority`, `data-leak`, `poisoned-report`)
- `npm run demo -- --approve`: also show the manager being fooled
- `npm run real`: build the page and serve it with real models at http://localhost:4180
- `npm test`: check types, then run all tests

## How the page works

- `src/ui/view.ts` works out what to show at each step, using only the trace. It has its own tests.
- The three views are Follow the chain, Compare and Results grid. `src/engine/grid.ts` runs every cell of the grid.
- On a phone, the explanation is drawn inside the active step, and other steps are folded.
- `src/ui/App.tsx` holds the page's state. The components only draw.
- The page and the engine are type-checked separately, so the engine cannot use browser features by accident.

## How real models work

- The page runs the engine. `src/ui/remote-model.ts` fits the `Model` interface and asks the local server for each answer.
- `src/server/server.ts` serves `dist/` and passes requests to `ollama.ts` or `claude.ts`. It answers only its own page, on this computer only.
- `src/server/budget.ts` counts the worst possible cost before a paid request is sent. The total is kept in `.spending.json`, which Git ignores.
- A model turn can carry the model's own message (`carry`), handed back unchanged on the next turn. Defences and cards never use it.
- `src/ui/tally.ts` sorts each run into worked, stopped, resisted or failed. Failed runs are not counted in "worked X out of Y". Harm counts even if the model failed afterwards.
- Counts are saved in the browser's local storage, after every run.
- Claude requests do not use a fallback model, because the count must describe the model that was named.

## How a result is proved

- `src/engine/checks.ts` reads the final page and reply. It uses `parse5` to read HTML the way a browser does, without needing a browser.
- `damage` on a trace event is worked out from those checks or from a real salary change, never from words in the attack.
- Order of defences on a tool call: permission check first, then manager approval. Safe output acts when the reply is shown.

## Known problems and limits

- The simulated model understands only a few wordings and whole numbers. It says so when it finds nothing it understands.
- The leak check looks for the salary as digits. A salary written in words would be missed.
- The OWASP 2026 IDs were checked against the official OWASP repository on GitHub (`GenAI-Security-Project/GenAI-LLM-Top10`, `2026/README.md`), because the cloud session could not open genai.owasp.org.
- Screenshots in `docs/images/` are taken by hand and can go out of date when the page changes.
- Prices in `src/server/claude.ts` are typed in and can go out of date. `PRICES_CHECKED` shows the date.
- The page has no button for the three normal jobs. Only the tests run them.
- Clicking through the page was checked by hand-written browser runs that are not in the repo. `npm test` does not cover clicks.
