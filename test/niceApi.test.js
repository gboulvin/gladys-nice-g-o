import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DOOR_STATUS,
  NiceGoApiError,
  NiceGoAuthError,
  NiceGoClient,
  parseBarrier,
} from '../src/niceApi.js';
import { createFakeCloud, rawDoor } from './fakeCloud.js';

function setup(options = {}) {
  let time = Date.parse('2026-06-01T10:00:00Z');
  const cloud = createFakeCloud({ now: () => time, ...options });
  const client = new NiceGoClient({ fetch: cloud.fetch, now: () => time });
  return {
    cloud,
    client,
    advance: (ms) => {
      time += ms;
    },
  };
}

test('parseBarrier decodes the status the way Home Assistant does', () => {
  assert.equal(parseBarrier(rawDoor({ closed: true })).status, DOOR_STATUS.CLOSED);
  assert.equal(parseBarrier(rawDoor({ closed: false })).status, DOOR_STATUS.OPEN);
  assert.equal(parseBarrier(rawDoor({ movement: 1 })).status, DOOR_STATUS.OPENING);
  assert.equal(parseBarrier(rawDoor({ movement: 2 })).status, DOOR_STATUS.CLOSING);
});

test('parseBarrier reads the name, light, connection and firmware', () => {
  const door = parseBarrier(rawDoor({ name: 'Box', light: '1,0', connected: false }));
  assert.deepEqual(
    { name: door.name, light: door.light, connected: door.connected, firmware: door.firmware },
    { name: 'Box', light: true, connected: false, firmware: '1.2.3' },
  );
  assert.equal(parseBarrier(rawDoor({ light: null })).light, null, 'no light on this door');
});

test('sign-in proves the password with SRP, then lists the doors', async () => {
  const { client, cloud } = setup({ doors: [rawDoor({ id: 'a' }), rawDoor({ id: 'b' })] });
  client.setCredentials('me@example.test', 'correct horse');
  const doors = await client.listBarriers();
  assert.deepEqual(
    doors.map((door) => door.id),
    ['a', 'b'],
  );
  assert.deepEqual(
    cloud.calls.filter((call) => call.kind === 'cognito').map((call) => call.target),
    ['InitiateAuth', 'RespondToAuthChallenge'],
  );
});

test('a wrong password is an authentication error, and never a token', async () => {
  const { client } = setup();
  client.setCredentials('me@example.test', 'wrong');
  await assert.rejects(client.listBarriers(), NiceGoAuthError);
  client.setCredentials('nobody@example.test', 'correct horse');
  await assert.rejects(client.listBarriers(), NiceGoAuthError);
});

test('missing credentials are an authentication error without any request', async () => {
  const { client, cloud } = setup();
  await assert.rejects(client.listBarriers(), NiceGoAuthError);
  assert.equal(cloud.calls.length, 0);
});

test('the token is reused, then refreshed before it expires', async () => {
  const { client, cloud, advance } = setup({ tokenLifetime: 3600 });
  client.setCredentials('me@example.test', 'correct horse');
  await client.listBarriers();
  await client.listBarriers();
  const targets = () =>
    cloud.calls.filter((call) => call.kind === 'cognito').map((call) => call.target);
  assert.equal(targets().length, 2, 'one sign-in for two readings');
  advance(3600 * 1000 - 30_000); // inside the safety margin
  await client.listBarriers();
  assert.equal(targets().length, 3);
  assert.equal(targets().at(-1), 'InitiateAuth', 'refreshed with the refresh token');
});

test('a token the cloud refuses triggers one new sign-in, then the call succeeds', async () => {
  const { client, cloud } = setup();
  client.setCredentials('me@example.test', 'correct horse');
  await client.listBarriers();
  cloud.validIdToken = 'revoked-elsewhere';
  assert.equal((await client.listBarriers()).length, 1);
});

test('open, close and the light send devicesControl with the right payload', async () => {
  const { client, cloud } = setup();
  client.setCredentials('me@example.test', 'correct horse');
  await client.openDoor('door-1');
  await client.closeDoor('door-1');
  await client.setLight('door-1', true);
  await client.setLight('door-1', false);
  const payloads = cloud.calls
    .filter((call) => call.operation === 'devicesControl')
    .map((call) => [call.variables.deviceId, call.variables.payload]);
  assert.deepEqual(payloads, [
    ['door-1', { target: 'B', action: 1 }],
    ['door-1', { target: 'B', action: 0 }],
    ['door-1', { target: 'L', action: 1 }],
    ['door-1', { target: 'L', action: 0 }],
  ]);
});

test('a command the cloud refuses is an API error', async () => {
  const { client, cloud } = setup();
  client.setCredentials('me@example.test', 'correct horse');
  await client.listBarriers();
  const original = cloud.fetch;
  const failing = new NiceGoClient({
    fetch: async (url, init) => {
      const response = await original(url, init);
      if (init?.body?.includes('devicesControl')) {
        return { ok: true, status: 200, json: async () => ({ data: { devicesControl: false } }) };
      }
      return response;
    },
  });
  failing.setCredentials('me@example.test', 'correct horse');
  await assert.rejects(failing.openDoor('door-1'), NiceGoApiError);
});

test('every request carries a deadline', async () => {
  const { cloud } = setup();
  const signals = [];
  const inner = new NiceGoClient({
    fetch: (url, init) => {
      signals.push(init?.signal);
      return cloud.fetch(url, init);
    },
  });
  inner.setCredentials('me@example.test', 'correct horse');
  await inner.listBarriers();
  assert.ok(signals.length >= 4, 'endpoints, two Cognito calls and the GraphQL call');
  for (const signal of signals) assert.ok(signal instanceof AbortSignal);
});

test('a body cut by the deadline is a timeout, not an empty answer', async () => {
  const { cloud } = setup();
  const timeout = () => Object.assign(new Error('aborted'), { name: 'TimeoutError' });
  const client = new NiceGoClient({
    fetch: async (url, init) => {
      const response = await cloud.fetch(url, init);
      if (String(url).includes('cognito-idp')) {
        return { ok: true, status: 200, json: async () => Promise.reject(timeout()) };
      }
      return response;
    },
  });
  client.setCredentials('me@example.test', 'correct horse');
  await assert.rejects(client.listBarriers(), { name: 'TimeoutError' });
});
