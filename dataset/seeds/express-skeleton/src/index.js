/**
 * Minimal Express-like router using stdlib http module.
 *
 * Exports `createApp()` which returns a handler function:
 *   handler(method, path, body?) -> { status, body }
 *
 * This avoids requiring express/npm install in the tempdir.
 * Tests import createApp directly.
 */
'use strict';

function createApp() {
  const routes = [];

  function use(method, path, handler) {
    routes.push({ method: method.toUpperCase(), path, handler });
  }

  function handle(method, path, body) {
    const m = method.toUpperCase();
    const match = routes.find(r => r.method === m && r.path === path);
    if (!match) {
      return { status: 404, body: { error: 'Not Found' } };
    }
    return match.handler(body);
  }

  // --- Existing routes ---
  use('GET', '/', () => ({ status: 200, body: { message: 'hello from express-skeleton' } }));
  use('GET', '/health', () => ({ status: 200, body: { alive: true } }));
  use('GET', '/version', () => ({ status: 200, body: { version: '1.0.0' } }));

  return { handle, use };
}

module.exports = { createApp };
