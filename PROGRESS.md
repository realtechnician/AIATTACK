# Progress

## Done

- **Stage 0:** plan agreed.
- **Stage 1:** engine, fake company, three tools, simulated model, attack 2 (hidden order), manager approval, terminal demo and tests.

## Next

- **Stage 2:** the page for attack 2, with the animated chain, approval card and before/after data. Wait for a yes before starting.

## Commands

- `npm install`: download the tools the project needs
- `npm run demo`: attack 2 without and with the defence
- `npm run demo -- --approve`: also show the manager being fooled
- `npm test`: check types, then run all tests

## Known problems and limits

- The simulated model does not use `get_staff_record` yet. The tool exists, but salary questions arrive in Stage 3, and the tool has no test yet.
- The simulated model understands only a few wordings and whole numbers. It says so when it finds no order.
- The OWASP 2026 IDs were checked through search results, not by opening the official page. Do that before showing them on screen.
