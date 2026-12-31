'use strict';

/**
 * Minimal integration test: applies all migrations and verifies no SQL errors
 * are thrown. Skipped cleanly when TEST_DATABASE_URL is not set.
 *
 * Requirements: 21.1, 23.2, 23.3
 */

const { it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const harness = require('./harness.js');

harness.runIntegration('Schema migrations', () => {
  let teardown;

  before(async () => {
    const result = await harness.setupSchema();
    teardown = result.teardown;
  });

  it('applies all migration files without SQL errors', () => {
    // If setupSchema() resolved without throwing, all SQL executed cleanly.
    assert.ok(typeof teardown === 'function', 'teardown should be a function');
  });

  after(async () => {
    if (typeof teardown === 'function') {
      await teardown();
    }
  });
});
