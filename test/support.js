// Shared fixtures: a fake Gladys wired to a service over a fake Nice G.O. cloud.

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { NiceGoClient } from '../src/niceApi.js';
import { createService } from '../src/service.js';
import { createFakeCloud, rawDoor } from './fakeCloud.js';

export async function setup({ doors = [rawDoor()] } = {}) {
  let time = Date.parse('2026-06-01T10:00:00Z');
  const cloud = createFakeCloud({ doors, now: () => time });
  const gladys = createFakeGladys();
  const client = new NiceGoClient({ fetch: cloud.fetch, now: () => time });
  const service = createService(gladys, { client, now: () => time });
  service.applyConfig(normalizeConfig({ email: 'me@example.test', password: 'correct horse' }));
  return {
    cloud,
    gladys,
    service,
    advance: (ms) => {
      time += ms;
    },
    doorId: gladys.externalIds('garage-door', doors[0]?.id ?? 'door-1').device,
  };
}
