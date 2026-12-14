import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { GARAGE_DOOR_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { buildDevice } from '../src/devices/index.js';
import { rawDoor } from './fakeCloud.js';
import { setup } from './support.js';

const widget = WIDGETS[GARAGE_DOOR_WIDGET];

test('the widget content is rendered exactly as sent', async () => {
  const { service, gladys, doorId } = await setup({ doors: [rawDoor({ light: '0,0' })] });
  const content = await widget.get(gladys, { settings: { door: doorId }, service });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components.filter((c) => c.type === 'button').length, 4);
});

test('opening asks for a confirmation', async () => {
  const { service, gladys, doorId } = await setup();
  const content = await widget.get(gladys, { settings: { door: doorId }, service });
  const open = content.components.find((c) => c.action?.key === 'open');
  assert.equal(open.action.confirm, true);
});

test('a door without light has no light tile and no light buttons', async () => {
  const { service, gladys, doorId } = await setup({ doors: [rawDoor({ light: null })] });
  const content = await widget.get(gladys, { settings: { door: doorId }, service });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(
    content.components.some((c) => c.type === 'value'),
    false,
  );
  assert.equal(content.components.filter((c) => c.type === 'button').length, 2);
});

test('the live light tile references a published feature', async () => {
  const { service, gladys, doorId } = await setup({ doors: [rawDoor({ light: '0,0' })] });
  const content = await widget.get(gladys, { settings: { door: doorId }, service });
  const tile = content.components.find((c) => c.type === 'value');
  const featureIds = buildDevice(gladys, service.doors()[0]).features.map((f) => f.external_id);
  assert.ok(featureIds.includes(tile.device_feature));
});

test('the status shows an offline door in danger', async () => {
  const { service, gladys, doorId } = await setup({ doors: [rawDoor({ connected: false })] });
  const content = await widget.get(gladys, { settings: { door: doorId }, service });
  const status = content.components.find((c) => c.type === 'status');
  assert.ok(status.items.some((item) => item.color === 'danger'));
});

test('an unknown door gives a valid explanatory content', async () => {
  const { service, gladys } = await setup();
  const content = await widget.get(gladys, { settings: { door: 'nope' }, service });
  assert.deepEqual(validateWidgetContent(content), []);
});

test('button actions run the command and answer with a toast', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { service, gladys, cloud, doorId } = await setup({ doors: [rawDoor({ light: '0,0' })] });
  await service.refresh();
  for (const actionKey of ['open', 'close', 'light_on', 'light_off']) {
    const toast = await widget.action(gladys, { actionKey, params: { door: doorId }, service });
    assert.ok(toast.en && toast.fr && toast.de && toast.es, `${actionKey} toast in 4 languages`);
  }
  assert.equal(cloud.calls.filter((c) => c.operation === 'devicesControl').length, 4);
  await assert.rejects(
    widget.action(gladys, { actionKey: 'explode', params: { door: doorId }, service }),
    /Unknown widget action/,
  );
  service.stop();
});

test('refreshWidgets nudges every declared widget', async () => {
  const { gladys } = await setup();
  refreshWidgets(gladys);
  assert.deepEqual(
    gladys.fake.widgetRefreshes.map((r) => r.key ?? r),
    [GARAGE_DOOR_WIDGET],
  );
});
