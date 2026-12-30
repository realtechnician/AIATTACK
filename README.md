# Break My AI Employee

A small AI red teaming lab. You attack a pretend AI worker, follow the attack link by link, switch on a defence, and see where the same attack stops.

**Red teaming** means attacking a system on purpose, with permission, to find its weak points.

![The hidden order attack, stopped by manager approval at step 5](docs/images/approval.png)

> **The AI here is simulated.** It is rule-based code, not a real AI model. These results teach how attacks travel. They do not prove how any real AI behaves.

## The story

"Sample Textiles Ltd" is an invented company. Its AI worker can read staff messages, look up staff records and change salaries. Five attacks try to misuse it, and three defences try to stop them. Every person, salary and message is made up.

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/realtechnician/AIATTACK.git
```

```bash
cd AIATTACK
```

```bash
npm install
```

```bash
npm run dev
```

Open the address it prints. After `npm install`, no internet is needed.

| Command | What it does |
|---|---|
| `npm test` | Checks the code's types, then runs every test |
| `npm run build` | Makes the finished static site in `dist/` |
| `npm run demo -- hidden-order` | Prints one attack in the terminal |
| `npm run demo -- hidden-order --approve` | Also shows the manager being fooled |

## What you can do

- **Follow the chain:** play, pause and step through a real recorded run. Untrusted text stays marked from the message to the damage.
- **Compare:** see the same attack without and with your chosen defences.
- **Results grid:** see all five attacks against every defence setting, calculated by running them.

![Compare view: the same attack without and with manager approval](docs/images/compare.png)

![Results grid: 25 results calculated by the engine](docs/images/results.png)

It also works on a phone and with a keyboard, and respects the "reduced motion" setting.

<img src="docs/images/phone.png" alt="The chain on a phone, with the explanation under the active step" width="300">

## The main lesson

In attacks 2 and 3, the permission check says **yes** and the attack still works. The manager started the job, so the AI acts with the manager's rights, even when the idea came from a worker's message. This is called the **confused deputy** problem. No single defence here stops all five attacks.

[LEARN.md](LEARN.md) teaches each attack as a full chain.

## How it is built

```
src/engine/   the lab itself: company, tools, model, defences, attacks, checks
src/ui/       the page, drawn only from the engine's recorded trace
src/cli/      the terminal demo
tests/        tests for the engine and for what the page shows
```

- The engine runs without a browser, and the page has no separate script for any attack.
- The model receives only text and a list of tools. It is never told which attack or defence is selected.
- An attack counts as "worked" only when the result proves it: a changed salary, a leaked salary, or a page element that came from a message.

It uses TypeScript, React and Vite, with Vitest for tests. `parse5` reads HTML the way a browser does.

## Limits

- **It is not a real AI.** The simulator is built to have certain weaknesses. A real model might resist these attacks, or fall for others.
- **It understands only a few wordings.** It says so when it does not understand. A failed edit does not mean your idea would fail on a real AI.
- **The defences are small examples**, not ready for a real company. There is no login, for example, so the lab simply states who started each job.
- **"Stopped" by approval means waiting.** If a person approves without reading the card, the attack succeeds.
- **The approval card cannot say which message caused a request.** It lists every message the AI had read.
- **The leak check looks for digits.** A salary written in words would be missed.
- **Trust labels are simple.** Once the AI has read untrusted text, everything it writes is marked untrusted, even the harmless parts.
- **Five attacks are not all attacks.** Passing this grid does not make a system safe.

## OWASP

Attacks are labelled with the **OWASP Top 10 for LLM Applications 2026**, checked against [OWASP's own repository](https://github.com/GenAI-Security-Project/GenAI-LLM-Top10/blob/main/2026/README.md). The 2025 list uses different numbers.

## Safety

The lab attacks only its own pretend worker. Its tools change data in memory and make no network calls. Please test only systems you own or have permission to test.
