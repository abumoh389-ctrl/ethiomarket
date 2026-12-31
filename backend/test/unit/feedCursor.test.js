'use strict'

const test = require('node:test')
const assert = require('node:assert')

const { encodeCursor, decodeCursor } = require('../../src/lib/feedCursor')

test('encodeCursor/decodeCursor round trip is exact for object payloads', () => {
  const payloads = [
    { published_at: '2024-05-01T10:00:00Z', id: 'b3a1c2d3-0000-4000-8000-000000000001' },
    { created_at: '2024-05-02T09:30:00.123Z' },
    { published_at: null, id: null, extra: { nested: [1, 2, 3] } },
    {},
  ]

  for (const payload of payloads) {
    const token = encodeCursor(payload)
    assert.strictEqual(typeof token, 'string')
    assert.deepStrictEqual(decodeCursor(token), payload)
    assert.strictEqual(encodeCursor(decodeCursor(token)), token)
  }
})

test('decodeCursor returns null for invalid tokens', () => {
  assert.strictEqual(decodeCursor(undefined), null)
  assert.strictEqual(decodeCursor(null), null)
  assert.strictEqual(decodeCursor(42), null)
  assert.strictEqual(decodeCursor(''), null)
  assert.strictEqual(decodeCursor('!!!not-base64-json!!!'), null)
  assert.strictEqual(decodeCursor(Buffer.from('plain text').toString('base64')), null)
  assert.strictEqual(decodeCursor(Buffer.from('"scalar"').toString('base64')), null)
  assert.strictEqual(decodeCursor(Buffer.from('null').toString('base64')), null)
})
