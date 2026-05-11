'use strict';
/**
 * Baseline tests for express-skeleton — must pass on the clean seed.
 * Run with: node --test tests/baseline.test.js  (Node 18+ built-in test runner)
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/index');

test('GET / returns 200', () => {
  const app = createApp();
  const res = app.handle('GET', '/');
  assert.equal(res.status, 200);
});

test('GET / returns hello message', () => {
  const app = createApp();
  const res = app.handle('GET', '/');
  assert.equal(res.body.message, 'hello from express-skeleton');
});

test('GET /health returns 200', () => {
  const app = createApp();
  const res = app.handle('GET', '/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.alive, true);
});

test('GET /version returns version string', () => {
  const app = createApp();
  const res = app.handle('GET', '/version');
  assert.equal(res.status, 200);
  assert.ok(typeof res.body.version === 'string');
});

test('unknown route returns 404', () => {
  const app = createApp();
  const res = app.handle('GET', '/nonexistent');
  assert.equal(res.status, 404);
});
