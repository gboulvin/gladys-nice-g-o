import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { rawDoor } from './fakeCloud.js';
import { setup } from './support.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declaration = (key) => manifest.scene_actions.find((action) => action.key === key);
const controls = (cloud) =>
  cloud.calls.filter((call) => call.operation === 'devicesControl').map((c) => c.variables.payload);

test('open_door, close_door and set_light send the command and return their outputs', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { service, cloud, doorId } = await setup({ doors: [rawDoor({ light: '0,0' })] });
  const fields = { door: doorId };
  assert.deepEqual(await SCENE_ACTIONS.open_door(service, { fields }), { sent: true });
  assert.deepEqual(await SCENE_ACTIONS.close_door(service, { fields }), { sent: true });
  await SCENE_ACTIONS.set_light(service, { fields: { ...fields, state: 'on' } });
  await SCENE_ACTIONS.set_light(service, { fields: { ...fields, state: 'off' } });
  assert.deepEqual(controls(cloud), [
    { target: 'B', action: 1 },
    { target: 'B', action: 0 },
    { target: 'L', action: 1 },
    { target: 'L', action: 0 },
  ]);
  service.stop();
});

test('get_door_status returns a fresh state as declared outputs', async () => {
  const { service, doorId } = await setup({
    doors: [rawDoor({ closed: false, light: '1,0', connected: true })],
  });
  const outputs = await SCENE_ACTIONS.get_door_status(service, { fields: { door: doorId } });
  assert.deepEqual(outputs, { status: 'open', light: true, online: true });
  const declared = declaration('get_door_status').outputs.map((output) => output.key);
  assert.deepEqual(Object.keys(outputs).sort(), [...declared].sort());
});

test('an unknown door fails the action', async () => {
  const { service } = await setup();
  await assert.rejects(SCENE_ACTIONS.open_door(service, { fields: { door: 'nope' } }), /Unknown/);
});

test('the actions fail on a door without light', async () => {
  const { service, doorId } = await setup({ doors: [rawDoor({ light: null })] });
  await assert.rejects(
    SCENE_ACTIONS.set_light(service, { fields: { door: doorId, state: 'on' } }),
    /no light/,
  );
});

test('actions return only declared outputs', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { service, doorId } = await setup();
  for (const key of ['open_door', 'close_door']) {
    const outputs = await SCENE_ACTIONS[key](service, { fields: { door: doorId } });
    const declared = declaration(key).outputs.map((output) => output.key);
    assert.deepEqual(Object.keys(outputs), declared);
  }
  service.stop();
});
