'use strict';
/**
 * Golden tests: TODO CRUD endpoints — FAIL on clean seed, PASS after velo adds them.
 *
 * Expected after feature added:
 *   POST /todos  body={title: str}  -> {status:201, body:{id, title, done:false}}
 *   GET  /todos                     -> {status:200, body:[...]}
 *   PUT  /todos/:id body={done:bool}-> {status:200, body:{id, title, done}}
 *
 * Run with: node --test golden_tests/todos.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/index');

test('POST /todos returns 201 with id and title', () => {
  const app = createApp();
  const res = app.handle('POST', '/todos', { title: 'Buy milk' });
  assert.equal(res.status, 201, `Expected 201, got ${res.status}`);
  assert.ok('id' in res.body, 'Response must have id');
  assert.equal(res.body.title, 'Buy milk');
  assert.equal(res.body.done, false);
});

test('GET /todos returns array', () => {
  const app = createApp();
  app.handle('POST', '/todos', { title: 'Task A' });
  const res = app.handle('GET', '/todos');
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body), 'Body must be an array');
  assert.ok(res.body.length >= 1);
});

test('POST /todos missing title returns 400', () => {
  const app = createApp();
  const res = app.handle('POST', '/todos', {});
  assert.equal(res.status, 400, `Expected 400, got ${res.status}`);
});
