const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadWorkflow, code, items, run, nodes, gemini, dateOffset } = require('./n8n-runner');


const API = loadWorkflow('pawcare-booking-api.json');
const DAILY = loadWorkflow('pawcare-daily-reminders.json');
const booking = { owner: 'Kemi Ade', phone: '0803 123 4567', email: 'Kemi@Example.com', pet: 'Biscuit',
  species: 'Dog', service: 'Vaccination', date: dateOffset(1), time: '09:00' };

test('a complete booking passes validation', async () => {
  const [out] = await run(code(API, 'Validate Booking'), { $json: { body: booking } });
  assert.equal(out.json.valid, true);
  assert.deepEqual(out.json.errors, []);
});

test('bad email, a past date and an out-of-hours time are all rejected', async () => {
  const body = { ...booking, email: 'x', date: dateOffset(-1), time: '08:00' };
  const [out] = await run(code(API, 'Validate Booking'), { $json: { body } });
  assert.equal(out.json.valid, false);
  assert.deepEqual(out.json.errors.sort(), ['date', 'email', 'time']);
});

test('a taken slot is refused and the next free slot is offered', async () => {
  const [valid] = await run(code(API, 'Validate Booking'), { $json: { body: booking } });
  const $ = nodes({ 'Validate Booking': items([valid]) });
  const [out] = await run(code(API, 'Check Slot'), { $, $input: items([{ json: { id: 'r1', Time: '09:00' } }, { json: { id: 'r2', Time: '09:30' } }]) });
  assert.equal(out.json.free, false);
  assert.equal(out.json.suggestion, '10:00');
});

test('a free slot gets a booking ID and a confirmation message', async () => {
  const [valid] = await run(code(API, 'Validate Booking'), { $json: { body: booking } });
  const $ = nodes({ 'Validate Booking': items([valid]) });
  const [out] = await run(code(API, 'Check Slot'), { $, $input: items([{ json: {} }]) });
  assert.equal(out.json.free, true);
  assert.match(out.json.bookingId, /^PC-[A-Z0-9]{6}$/);
  assert.match(out.json.confirmation, /Biscuit/);
});

test('reminders skip owners with no contact details and format WhatsApp numbers', async () => {
  const [cfg] = await run(code(DAILY, 'Config'));
  const $ = nodes({ Config: items([cfg]) });
  const rows = [
    { json: { id: 'v1', 'Due Date': dateOffset(-6), Vaccine: 'Rabies', 'Owner Name': ['Ngozi Okafor'], 'Pet Name': ['Bingo'], Species: ['Dog'], 'Owner Email': ['n@x.com'], 'Owner WhatsApp': ['0803 111 2201'] } },
    { json: { id: 'v2', 'Due Date': dateOffset(3), Vaccine: 'FVRCP', 'Owner Name': ['Grace Udo'], 'Pet Name': ['Snow'], Species: ['Cat'] } },
  ];
  const out = await run(code(DAILY, 'Prepare Reminders'), { $, $input: items(rows) });
  assert.equal(out.length, 1);
  assert.equal(out[0].json.phone, '2348031112201');
});

test('if the AI fails, the clinic\'s template reminder is sent instead', async () => {
  const [cfg] = await run(code(DAILY, 'Config'));
  const rows = [{ json: { id: 'v1', 'Due Date': dateOffset(-6), Vaccine: 'Rabies', 'Owner Name': ['Ngozi Okafor'], 'Pet Name': ['Bingo'], Species: ['Dog'], 'Owner Email': ['n@x.com'] } }];
  const prep = await run(code(DAILY, 'Prepare Reminders'), { $: nodes({ Config: items([cfg]) }), $input: items(rows) });
  const $ = nodes({ Config: items([cfg]), 'Prepare Reminders': items(prep) });
  const [out] = await run(code(DAILY, 'Parse or Fallback'), { $, $input: items([{ json: { error: 'timeout' } }]) });
  assert.equal(out.json.usedFallback, true);
  assert.match(out.json.subject, /Bingo/);
});

test('next doses are scheduled and unknown vaccines are skipped', async () => {
  const [cfg] = await run(code(DAILY, 'Config'));
  const $ = nodes({ Config: items([cfg]) });
  const out = await run(code(DAILY, 'Schedule Next Doses'), { $, $input: items([{ json: { id: 'a1', Date: dateOffset(-1), Pet: ['recPET'], 'Vaccines Given': ['Rabies', 'Mystery'] } }]) });
  assert.equal(out.length, 1);
  assert.equal(out[0].json.vaccine, 'Rabies');
});
