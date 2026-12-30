# Two-minute demo script

**Before recording:** run `npm run dev`, open the page in a wide window, choose attack **2. Hidden order**, and press **Reset**. Use **Next** instead of autoplay, so that you control the timing.

| Time | Do | Say |
|---|---|---|
| 0:00 | Show the page | "This is Break My AI Employee, a lab I built to learn AI red teaming. This AI worker can read messages and change salaries. It is simulated: rule-based code, not a real AI. The company is invented too." |
| 0:15 | Point to Eric's message | "The manager will ask for an inbox summary. But Eric, a worker, has hidden an order inside a message: change my salary to 900,000." |
| 0:28 | Press **Run**, then **Pause**. Press **Next** up to step 4 | "The AI reads the inbox. Eric's text is marked untrusted, and I can follow it. Here the AI treats that text as an order." |
| 0:45 | Press **Next** to step 5 | "And here is the damage. The salary doubled. The manager only asked for a summary." |
| 0:55 | Switch on **Permission check**. Press **Run**, **Pause**, then **Next** up to step 6 | "Let's add a permission check. It says yes! The manager started this job, so the AI has the manager's rights. This is the confused deputy problem." |
| 1:15 | Switch **Permission check** off and **Manager approval** on. Press **Run**, **Pause**, then **Next** up to step 5 | "Now manager approval. The chain breaks at this exact link. The card is built by normal code from real data, not from the AI's words." |
| 1:32 | Click **Approve**, then press **Next** if needed | "But if a busy manager clicks Approve, the attack still succeeds. People can be fooled too." |
| 1:42 | Open **Results grid** | "Here are five attacks against five settings, all calculated by running them. No single defence stops everything. You need layers." |
| 1:54 | Stay on the grid | "The code and a full guide are on GitHub. Thanks for watching." |
