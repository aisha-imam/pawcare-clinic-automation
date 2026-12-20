// Structural checks that run on every workflow file in /workflow.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'workflow');
const TRIGGERS = /Trigger|webhook|formTrigger|scheduleTrigger|errorTrigger|manualTrigger/i;

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const wf = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  const names = new Set(wf.nodes.map((n) => n.name));

  test(`${file}: every connection points to a real node`, () => {
    for (const [from, outs] of Object.entries(wf.connections)) {
      assert.ok(names.has(from), `unknown source node "${from}"`);
      for (const branch of outs.main || []) {
        for (const c of branch || []) assert.ok(names.has(c.node), `unknown target "${c.node}"`);
      }
    }
  });

  test(`${file}: node names are unique`, () => {
    assert.equal(names.size, wf.nodes.length);
  });

  test(`${file}: every Code node compiles`, () => {
    for (const n of wf.nodes.filter((n) => n.type === 'n8n-nodes-base.code')) {
      assert.doesNotThrow(
        () => new Function('$', '$input', '$json', `return (async () => {${n.parameters.jsCode}})()`),
        `syntax error in "${n.name}"`
      );
    }
  });

  test(`${file}: no step is left unconnected`, () => {
    const targets = new Set();
    for (const outs of Object.values(wf.connections))
      for (const branch of outs.main || []) for (const c of branch || []) targets.add(c.node);
    const loose = wf.nodes.filter(
      (n) => n.type !== 'n8n-nodes-base.stickyNote' && !TRIGGERS.test(n.type) && !targets.has(n.name)
    );
    assert.deepEqual(loose.map((n) => n.name), []);
  });

  test(`${file}: no real credentials are committed`, () => {
    for (const n of wf.nodes) {
      for (const cred of Object.values(n.credentials || {})) {
        assert.equal(cred.id, 'REPLACE', `"${n.name}" has a real credential id`);
      }
    }
    const raw = JSON.stringify(wf);
    assert.doesNotMatch(raw, /AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9]{20,}|xox[bp]-/);
  });
}
