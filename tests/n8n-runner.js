// Minimal runner for n8n Code-node JavaScript, so the logic can be tested
// without a running n8n instance. It mimics $, $input and $json.
const fs = require('fs');
const path = require('path');

function loadWorkflow(file) {
  return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'workflow', file), 'utf8'));
}
function code(wf, nodeName) {
  const node = wf.nodes.find((n) => n.name === nodeName);
  if (!node) throw new Error(`Node not found: ${nodeName}`);
  return node.parameters.jsCode;
}
function items(arr) {
  return { all: () => arr, first: () => arr[0], item: arr[0] };
}
function run(src, ctx = {}, self = {}) {
  const fn = new Function('$', '$input', '$json', `return (async () => {${src}})()`);
  return fn.call(self, ctx.$, ctx.$input, ctx.$json);
}
function nodes(map) {
  return (name) => {
    if (!(name in map)) throw new Error(`Test did not provide node output: ${name}`);
    return map[name];
  };
}
function gemini(obj) {
  const text = typeof obj === 'string' ? obj : JSON.stringify(obj);
  return { json: { candidates: [{ content: { parts: [{ text }] } }] } };
}
function dateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
module.exports = { loadWorkflow, code, items, run, nodes, gemini, dateOffset };
