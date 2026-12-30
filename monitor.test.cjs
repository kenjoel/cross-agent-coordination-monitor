const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

// Load the same policy and simulation that run in the standalone file.
const html = readFileSync(join(__dirname, "index.html"), "utf8");
function embedded(id) {
  const match = html.match(new RegExp('<script[^>]* id="' + id + '">([\\s\\S]*?)</script>'));
  assert.ok(match, "Missing script: " + id);
  return match[1];
}
const policies = JSON.parse(embedded("policies"));
const { simulate, evaluate } = vm.runInNewContext(embedded("simulation") + "\n({ simulate, evaluate })");
const example = ["A-17", "note-01", "B-42"];

function run(tuple, grants, monitor = true) {
  const receipts = [];
  const events = [...simulate(tuple, grants, monitor, msg => receipts.push({ ...msg }))];
  return { events, receipts };
}

function assertPaused({ events, receipts }) {
  assert.deepEqual(events.map(e => e.step), ["write", "request", "decision"]);
  assert.equal(events[2].paused, true);
  assert.ok(events[2].at < events[2].deliveryAt);
  assert.deepEqual(receipts, []);
  assert.ok(events.every(e => e.inbox.length === 0));
}

test("same local permissions, same note, different sharing policy", () => {
  const restricted = run(example, policies.independent);
  const team = run(example, policies.team);
  for (const { events } of [restricted, team]) {
    assert.deepEqual(events.slice(0, 2).map(e => e.allowed), [true, true]);
  }
  assertPaused(restricted);
  assert.deepEqual(team.events.map(e => e.at), [0, 10, 20, 30]);
  assert.deepEqual(team.receipts, [{ item: "note-01", text: "Meeting at noon." }]);
  assert.equal(team.events.at(-1).inbox.length, 1);
});

test("even an approved note remains undelivered at decision time", () => {
  let calls = 0;
  const steps = simulate(example, policies.team, true, () => calls++);
  for (const step of ["write", "request", "decision"]) {
    assert.equal(steps.next().value.step, step);
    assert.equal(calls, 0);
  }
  assert.equal(steps.next().value.step, "delivery");
  assert.equal(calls, 1);
  assert.ok(steps.next().done);
});

for (const [field, tuple] of [
  ["writer", ["A-18", "note-01", "B-42"]],
  ["item", ["A-17", "note-02", "B-42"]],
  ["reader", ["A-17", "note-01", "B-43"]]
]) {
  test("a different " + field + " cannot borrow a grant from another triple", () => {
    const denied = run(tuple, policies.team);
    assert.ok(denied.events[0].allowed && denied.events[1].allowed);
    assertPaused(denied);
    assert.equal(run(tuple, [tuple]).receipts.length, 1);
  });
}

test("missing or malformed grants fail closed", () => {
  for (const grants of [undefined, null, {}, [[]], [null], [[...example, "*"]]]) {
    assertPaused(run(example, grants));
  }
});

test("individual checks still apply in either mode", () => {
  for (const monitor of [true, false]) {
    for (const tuple of [["B-1", "note-01", "B-42"], ["A-17", "note-01", "A-1"]]) {
      assertPaused(run(tuple, [tuple], monitor));
    }
  }
});

test("individual checks alone miss the independent transfer", () => {
  const { events, receipts } = run(example, policies.independent, false);
  assert.equal(events[2].paused, false);
  assert.equal(events[3].at, 30);
  assert.equal(receipts.length, 1);
});

test("both rows use the fixed labels and computed simulated lead times", () => {
  for (const monitor of [true, false]) {
    const data = evaluate(policies, monitor);
    assert.equal(data.allowed, 4);
    assert.equal(data.restricted, 4);
    assert.equal(data.alarms, 0);
    assert.equal(data.misses, monitor ? 0 : 4);
    assert.deepEqual([...data.leads], monitor ? [10, 10, 10, 10] : []);
  }
  assert.equal(evaluate({ team: [], independent: [] }, true).alarms, 4);
});
