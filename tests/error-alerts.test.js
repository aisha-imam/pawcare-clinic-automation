const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadWorkflow, code, run } = require('./n8n-runner');

const wf = loadWorkflow('error-alerts.json');

test('error alert names the workflow, the failed step and the error', async () => {
  const [out] = await run(code(wf, 'Format Alert'), {
    $json: {
      workflow: { name: 'Daily Reminders' },
      execution: { id: '231', url: 'https://n8n.example.com/execution/231', lastNodeExecuted: 'Send Reminder Email',
        error: { message: 'Gmail: 401 invalid credentials' }, mode: 'trigger' },
    },
  });
  assert.match(out.json.subject, /Daily Reminders/);
  assert.match(out.json.subject, /Send Reminder Email/);
  assert.match(out.json.text, /401 invalid credentials/);
  assert.match(out.json.text, /execution\/231/);
});

test('error alert still works when n8n sends almost no detail', async () => {
  const [out] = await run(code(wf, 'Format Alert'), { $json: {} });
  assert.match(out.json.subject, /Unknown workflow/);
  assert.match(out.json.text, /Unknown error/);
});
