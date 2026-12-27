import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { noteTracker } from '../src/noteAnalytics.ts';

const config = file => JSON.parse(readFileSync(new URL('../' + file, import.meta.url), 'utf8'));

test('Android Firebase configuration matches the Expo application and the iOS project', () => {
  const { expo } = config('app.json');
  const android = config('google-services.json');
  const plist = readFileSync(new URL('../GoogleService-Info.plist', import.meta.url), 'utf8');
  assert.ok(expo.platforms.includes('android') && expo.platforms.includes('ios'));
  assert.equal(expo.android.googleServicesFile, './google-services.json');
  assert.ok(android.client.some(client => client.client_info.android_client_info.package_name === expo.android.package));
  assert.ok(plist.includes('<key>PROJECT_ID</key>') && plist.includes('<string>' + android.project_info.project_id + '</string>'));
  assert.equal(android.project_info.project_number, plist.match(/<key>GCM_SENDER_ID<\/key>\s*<string>(\d+)<\/string>/)?.[1]);
});

test('native analytics and crash reporting are off by default', () => {
  const flags = config('firebase.json')['react-native'];
  assert.equal(flags.analytics_auto_collection_enabled, false);
  assert.equal(flags.crashlytics_auto_collection_enabled, false);
  assert.equal(flags.google_analytics_adid_collection_enabled, false);
  assert.equal(flags.google_analytics_ssaid_collection_enabled, false);
});

test('only opted-in note interactions send event names without note data', async () => {
  const calls = [];
  const send = (...args) => { calls.push(args); };
  const allowed = { choice: true, saving: false, error: false };
  for (const choice of [undefined, null, false]) {
    noteTracker({ ...allowed, choice }, send)('note_list_open');
  }
  noteTracker({ ...allowed, saving: true }, send)('note_new');
  noteTracker({ ...allowed, error: true }, send)('note_delete');
  const track = noteTracker(allowed, send);
  track('note_list_open');
  track('note_create');
  noteTracker({ ...allowed, choice: false }, send)('note_update');
  await Promise.resolve();
  assert.deepEqual(calls, [['note_list_open'], ['note_create']]);
});

test('a failed analytics call does not break the notes flow', async () => {
  const allowed = { choice: true, saving: false, error: false };
  const track = noteTracker(allowed, () => { throw new Error('offline'); });
  const reject = noteTracker(allowed, async () => { throw new Error('offline'); });
  track('note_delete');
  reject('note_open');
  await new Promise(resolve => setImmediate(resolve));
});
