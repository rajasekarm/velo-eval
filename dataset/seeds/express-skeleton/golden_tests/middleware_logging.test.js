'use strict';
/**
 * Golden tests: request-logging middleware — FAIL on clean seed.
 *
 * Expected after feature added:
 *   app exposes a `logs` array (or getLogs() method) populated with one entry
 *   per dispatched request: {method, path, status, ts}
 *
 * Run with: node --test golden_tests/middleware_logging.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/index');

test('getLogs is defined on app', () => {
  const app = createApp();
  assert.ok(typeof app.getLogs === 'function', 'Expected app.getLogs() to exist');
});

test('request is logged after dispatch', () => {
  const app = createApp();
  app.handle('GET', '/');
  const logs = app.getLogs();
  assert.ok(Array.isArray(logs));
  assert.ok(logs.length >= 1, 'Expected at least one log entry');
  const entry = logs[0];
  assert.equal(entry.method, 'GET');
  assert.equal(entry.path, '/');
  assert.equal(entry.status, 200);
});

test('unknown route is also logged with status 404', () => {
  const app = createApp();
  app.handle('GET', '/no-such-path');
  const logs = app.getLogs();
  const entry = logs.find(l => l.path === '/no-such-path');
  assert.ok(entry, 'Expected log entry for unknown path');
  assert.equal(entry.status, 404);
});
