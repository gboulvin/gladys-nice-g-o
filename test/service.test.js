import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';
import { rawDoor } from './fakeCloud.js';
import { setup } from './support.js';

test('normalizeConfig applies the defaults and clamps the refresh interval', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
  assert.equal(normalizeConfig({ poll_frequency: '5' }).poll_frequency, 60);
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
  assert.equal(normalizeConfig({ email: '  me@example.test ' }).email, 'me@example.test');
});

test('the doors of the account are published as devices with complete features', async () => {
  const { service, gladys } = await setup({
    doors: [rawDoor({ id: 'a', name: 'Left' }), rawDoor({ id: 'b', name: 'Right', light: null })],
  });
  await service.publishDevices();
  const devices = gladys.fake.discoveredDevices;
  assert.deepEqual(
    devices.map((device) => device.name),
    ['Left', 'Right'],
  );
  assert.equal(devices[0].external_id, gladys.externalIds('garage-door', 'a').device);
  assert.equal(devices[0].poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  assert.equal(devices[0].features.length, 2, 'door and light');
  assert.equal(devices[1].features.length, 1, 'no light, no light switch');
  for (const device of devices) {
    for (const feature of device.features) {
      assert.equal(typeof feature.name, 'string');
      assert.equal(typeof feature.min, 'number');
      assert.equal(typeof feature.max, 'number');
      assert.equal(typeof feature.read_only, 'boolean');
      assert.equal(typeof feature.has_feedback, 'boolean');
    }
  }
});

test('reading publishes the states and the connection status', async () => {
  const { service, gladys, doorId } = await setup({
    doors: [rawDoor({ closed: false, light: '1,0' })],
  });
  await service.refresh();
  assert.equal(gladys.fake.lastState(`${doorId}:door`), 1, 'open');
  assert.equal(gladys.fake.lastState(`${doorId}:light`), 1);
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('a door that is moving counts as not closed', async () => {
  const { service, gladys, doorId } = await setup({ doors: [rawDoor({ movement: 2 })] });
  await service.refresh();
  assert.equal(gladys.fake.lastState(`${doorId}:door`), 1);
});

test('a change fires one trigger, the very first reading fires none', async () => {
  const { service, gladys, cloud, doorId } = await setup();
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 0);
  cloud.doors[0] = rawDoor({ closed: false, movement: 1 });
  await service.refresh();
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 1, 'no change, no event');
  assert.equal(gladys.fake.sceneEvents[0].key, 'door_state_changed');
  assert.equal(gladys.fake.sceneEvents[0].data.status, 'opening');
  assert.equal(gladys.fake.sceneEvents[0].data.previous_status, 'closed');
  assert.equal(gladys.fake.sceneEvents[0].data.door, doorId);
});

test('losing the connection of a door fires door_connection_changed', async () => {
  const { service, gladys, cloud } = await setup();
  await service.refresh();
  cloud.doors[0] = rawDoor({ connected: false });
  await service.refresh();
  const [event] = gladys.fake.sceneEvents;
  assert.equal(event.key, 'door_connection_changed');
  assert.equal(event.data.state, 'offline');
});

test('polls are skipped until the refresh interval is over', async () => {
  const { service, cloud, advance } = await setup();
  const reads = () => cloud.calls.filter((call) => call.operation === 'devicesListAll').length;
  assert.equal(await service.poll(), true);
  advance(20_000);
  assert.equal(await service.poll(), false, 'default 60 s: not due yet');
  advance(40_000);
  assert.equal(await service.poll(), true, 'due, with the half-minute tolerance');
  service.applyConfig(
    normalizeConfig({ email: 'me@example.test', password: 'correct horse', poll_frequency: 300 }),
  );
  assert.equal(await service.poll(), true, 'a new config reads again');
  advance(120_000);
  assert.equal(await service.poll(), false);
  advance(180_000);
  assert.equal(await service.poll(), true);
  assert.equal(reads(), 4);
});

test('concurrent readings share one request', async () => {
  const { service, cloud } = await setup();
  await Promise.all([service.refresh(), service.refresh(), service.refresh()]);
  assert.equal(cloud.calls.filter((call) => call.operation === 'devicesListAll').length, 1);
});

test('onSetValue: the door feature opens and closes, the light switches', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { service, cloud, doorId } = await setup({ doors: [rawDoor({ light: '0,0' })] });
  await service.refresh();
  const device = { external_id: doorId };
  const control = () =>
    cloud.calls
      .filter((call) => call.operation === 'devicesControl')
      .map((c) => c.variables.payload);
  await service.setValue(device, { external_id: `${doorId}:door` }, 1);
  await service.setValue(device, { external_id: `${doorId}:door` }, 0);
  await service.setValue(device, { external_id: `${doorId}:light` }, 1);
  assert.deepEqual(control(), [
    { target: 'B', action: 1 },
    { target: 'B', action: 0 },
    { target: 'L', action: 1 },
  ]);
  await assert.rejects(service.setValue(device, { external_id: `${doorId}:door` }, 2), /stopped/);
  await assert.rejects(
    service.setValue({ external_id: 'nope' }, { external_id: 'x' }, 1),
    /Unknown/,
  );
  service.stop();
});

test('a command is followed by a new reading a few seconds later', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { service, cloud } = await setup();
  await service.refresh();
  const reads = () => cloud.calls.filter((call) => call.operation === 'devicesListAll').length;
  await service.command(service.doors()[0], 'open');
  assert.equal(reads(), 1);
  t.mock.timers.tick(5000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(reads(), 2);
});

test('a refused sign-in reports the connection as down', async () => {
  const { service, gladys } = await setup();
  service.applyConfig(normalizeConfig({ email: 'me@example.test', password: 'wrong' }));
  await assert.rejects(service.refresh());
  assert.equal(gladys.fake.connectionStatus.connected, false);
});
