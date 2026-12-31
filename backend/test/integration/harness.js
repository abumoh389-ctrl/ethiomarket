'use strict';

/**
 * Integration test harness.
 *
 * When TEST_DATABASE_URL is set this module applies every migration under
 * backend/migrations/*.sql in filename order and returns a teardown function
 * that runs the paired *_rollback.sql files in reverse order.
 *
 * When TEST_DATABASE_URL is NOT set every export signals that tests should be
 * skipped so callers can emit an explicit message rather than fail.
 *
 * Requirements: 21.1, 23.2, 23.3
 */

const path = require('node:path');
const fs = require('node:fs');
const { describe } = require('node:test');

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

const SKIP_REASON = 'TEST_DATABASE_URL not set — integration tests skipped';

if (!TEST_DATABASE_URL) {
  module.exports = {
    skip: true,
    reason: SKIP_REASON,
    setupSchema: null,
    runIntegration,
  };
} else {
  module.exports = {
    skip: false,
    reason: null,
    setupSchema,
    runIntegration,
  };
}

/**
 * Reads all *.sql files from backend/migrations/ in filename order (excludes
 * *_rollback.sql), executes them against TEST_DATABASE_URL, and returns a
 * teardown() function that runs the paired *_rollback.sql files in reverse
 * order.
 *
 * @returns {Promise<{ teardown: () => Promise<void> }>}
 */
async function setupSchema() {
  const { Client } = require('pg');

  const migrationsDir = path.resolve(__dirname, '../../migrations');

  const allFiles = fs.readdirSync(migrationsDir).sort();

  const migrationFiles = allFiles.filter(
    (f) => f.endsWith('.sql') && !f.endsWith('_rollback.sql'),
  );

  const rollbackFiles = allFiles.filter((f) => f.endsWith('_rollback.sql'));

  const client = new Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();

  try {
    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      if (sql.trim()) {
        await client.query(sql);
      }
    }
  } catch (err) {
    await client.end();
    throw err;
  }

  async function teardown() {
    // Run rollback files in reverse filename order.
    const reversedRollbacks = [...rollbackFiles].reverse();
    try {
      for (const file of reversedRollbacks) {
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        if (sql.trim()) {
          await client.query(sql);
        }
      }
    } finally {
      await client.end();
    }
  }

  return { teardown };
}

/**
 * Wraps a test suite so it is automatically skipped when no test database is
 * configured, emitting SKIP_REASON as the skip message.
 *
 * @param {string} name  - Suite name passed to describe / describe.skip.
 * @param {() => void} fn - Suite callback.
 */
function runIntegration(name, fn) {
  if (!TEST_DATABASE_URL) {
    // node:test's describe.skip marks the whole suite as skipped.
    describe.skip(`${name} [${SKIP_REASON}]`, fn);
  } else {
    describe(name, fn);
  }
}
