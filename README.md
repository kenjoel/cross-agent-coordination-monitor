# Cross-Agent Coordination Monitor

Double-click **index.html** in a local copy of this folder. It runs offline without a server, packages or an API key.

Agent A writes “Meeting at noon.” to `note-01`. Agent B requests that same item. Both local checks pass. Select a policy to replay the request, or use **Replay** to reset the mock inbox and repeat it.

- **Independent evaluation** has no grants. The monitor pauses before calling the receiver. Agent B’s inbox stays empty.
- **Authorized teamwork** grants the exact combination `A-17 → note-01 → B-42`. One note arrives.
- Turn **Cross-agent check** off under independent evaluation to expose the blind spot. The note arrives. “Missed transfer” is a retrospective demo label. No alert fired.

The operator supplies grants in the embedded `policies` JSON block, outside the agents. The monitor looks up the writer from the stored item and requires one grant matching all three IDs. The model assumes trustworthy IDs and a single store. It uses synthetic data only, cannot infer intent and does not cover other channels.

## Reproduce the comparison

From this folder, run `node --test monitor.test.cjs` with Node.js 20 or newer. The tests load the logic and policies directly from the HTML.

The table runs eight fixed cases per mode, independent of clicks. Four approved triples should pass. Four restricted cases should pause, covering independent evaluation and one change each to the writer, item or reader.

| Mode | Approved cases paused | Restricted cases delivered | Alert |
| --- | ---: | ---: | --- |
| Cross-agent check on | 0/4 | 0/4 | 10 simulated ms before scheduled delivery |
| Individual checks only | 0/4 | 4/4 | None |

The simulated clock places the write at 0 ms, request at 10 ms, decision at 20 ms and possible delivery at 30 ms. Playback is slowed for visibility. These fixtures illustrate the rule and provide no estimate of real-world accuracy or latency.
