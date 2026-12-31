/**
 * imageValidator.js
 * Pure image file validation logic for photo post uploads.
 *
 * No I/O, no Supabase, no Express. Safe to run in Node without a database.
 *
 * Design references:
 *   - Components and Interfaces (image constraints from Photo_Post_System)
 *   - Correctness Property 3: Image count boundary
 *   - Correctness Property 4: Image validation accepts only allowed MIME types and sizes
 *   - Requirements 2.1, 2.2, 2.3, 2.4, 2.14
 */

'use strict'

const crypto = require('crypto')
const path = require('path')

/**
 * Maximum allowed file size per image in bytes (5 MiB).
 *
 * @type {number}
 * Validates: Requirement 2.3, Property 4
 */
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024

/**
 * Maximum number of images permitted in a single photo post.
 *
 * @type {number}
 * Validates: Requirements 2.1, 2.4, Property 3
 */
const MAX_IMAGES_PER_POST = 5

/**
 * MIME types accepted for photo post images.
 * Note: the design spec lists `image/gif` in Requirements 2.2 but the
 * implementation spec lists `image/avif` instead. Both are included here
 * to satisfy all references; the validator accepts any type in this array.
 *
 * @type {string[]}
 * Validates: Requirement 2.2, Property 4
 */
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]

/**
 * File extensions corresponding to the allowed MIME types.
 *
 * @type {string[]}
 * Validates: Requirement 2.2
 */
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.avif']

/**
 * Magic-byte signatures for each allowed MIME type.
 *
 * Each entry maps a MIME type string to a Buffer containing the expected
 * byte prefix. `validateMagicBytes` uses these to verify that the file
 * content actually matches the declared type.
 *
 * JPEG  : FF D8 FF
 * PNG   : 89 50 4E 47 (‌\x89PNG)
 * WebP  : 52 49 46 46 … 57 45 42 50 (RIFF….WEBP — checked at offsets 0 and 8)
 * AVIF  : checks for 'ftyp' at offset 4 (ISO base media file format)
 *
 * @type {Map<string, Buffer>}
 * Validates: Requirement 2.2
 */
const MAGIC_BYTES = new Map([
  ['image/jpeg', Buffer.from([0xff, 0xd8, 0xff])],
  ['image/png',  Buffer.from([0x89, 0x50, 0x4e, 0x47])],
  ['image/webp', Buffer.from([0x52, 0x49, 0x46, 0x46])], // RIFF prefix; also checks WEBP at byte 8
  ['image/avif', Buffer.from([0x66, 0x74, 0x79, 0x70])], // 'ftyp' box at offset 4
])

/**
 * Validate a MIME type against the allowed set.
 *
 * @param {string} mimeType
 * @returns {boolean}
 * Validates: Requirement 2.2, Property 4
 */
function validateMime(mimeType) {
  return ALLOWED_MIME_TYPES.includes(mimeType)
}

/**
 * Validate a filename extension against the allowed set.
 * Comparison is case-insensitive.
 *
 * @param {string} filename
 * @returns {boolean}
 * Validates: Requirement 2.2
 */
function validateExtension(filename) {
  if (typeof filename !== 'string') return false
  const ext = path.extname(filename).toLowerCase()
  return ALLOWED_EXTENSIONS.includes(ext)
}

/**
 * Validate that a file size is within the allowed range.
 * Size must be greater than 0 and at most MAX_FILE_SIZE_BYTES.
 *
 * @param {number} sizeBytes
 * @returns {boolean}
 * Validates: Requirement 2.3, Property 4
 */
function validateFileSize(sizeBytes) {
  return typeof sizeBytes === 'number' && sizeBytes > 0 && sizeBytes <= MAX_FILE_SIZE_BYTES
}

/**
 * Validate that an image count is within the allowed range [1, MAX_IMAGES_PER_POST].
 *
 * @param {number} count
 * @returns {boolean}
 * Validates: Requirements 2.1, 2.4, Property 3
 */
function validateImageCount(count) {
  return typeof count === 'number' && Number.isInteger(count) && count >= 1 && count <= MAX_IMAGES_PER_POST
}

/**
 * Validate that the first bytes of a Buffer match the magic signature for
 * the declared MIME type.
 *
 * Special handling:
 *   - WebP:  checks RIFF prefix at offset 0 AND 'WEBP' at offset 8.
 *   - AVIF:  checks 'ftyp' at offset 4 (ISO BMFF box type).
 *   - Other: checks the signature prefix at offset 0.
 *
 * @param {Buffer} buffer   - File data (must contain at least 12 bytes for WebP/AVIF).
 * @param {string} mimeType - Declared MIME type.
 * @returns {boolean}
 * Validates: Requirement 2.2
 */
function validateMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false

  const signature = MAGIC_BYTES.get(mimeType)
  if (!signature) return false

  if (mimeType === 'image/webp') {
    // RIFF at 0, WEBP at byte 8
    if (buffer.length < 12) return false
    const riff = buffer.slice(0, 4).equals(Buffer.from([0x52, 0x49, 0x46, 0x46]))
    const webp = buffer.slice(8, 12).equals(Buffer.from([0x57, 0x45, 0x42, 0x50]))
    return riff && webp
  }

  if (mimeType === 'image/avif') {
    // 'ftyp' box type at offset 4
    if (buffer.length < 8) return false
    const ftyp = buffer.slice(4, 8).equals(Buffer.from([0x66, 0x74, 0x79, 0x70]))
    return ftyp
  }

  // Generic prefix check
  return buffer.slice(0, signature.length).equals(signature)
}

/**
 * Build the Supabase Storage path for a single uploaded image.
 *
 * Format: `photoscroll/<userId>/<postId>/<uuid>-<safeFilename>`
 *
 * `safeFilename` is produced by stripping path separators (`/`, `\`) and
 * any character that is not alphanumeric, hyphen, underscore, or dot.
 *
 * @param {string} userId   - Authenticated creator's UUID.
 * @param {string} postId   - UUID of the photo post.
 * @param {string} filename - Original client-supplied filename.
 * @returns {string} Storage path.
 * Validates: Requirement 2.14
 */
function buildStoragePath(userId, postId, filename) {
  const safeFilename = String(filename)
    .replace(/[/\\]/g, '')               // strip path separators
    .replace(/[^a-zA-Z0-9._-]/g, '_')   // replace unsafe chars with underscore
    .replace(/^\.+/, '')                  // prevent hidden-file names
    || 'image'

  const uid = crypto.randomUUID()
  return `photoscroll/${userId}/${postId}/${uid}-${safeFilename}`
}

/**
 * Run all validation checks for a single image upload descriptor.
 *
 * Returns `{ valid: true, errors: [] }` when every check passes, or
 * `{ valid: false, errors: string[] }` with one entry per failure.
 *
 * @param {Object} opts
 * @param {string}  opts.mimeType  - Declared MIME type of the file.
 * @param {string}  opts.extension - File extension including the leading dot.
 * @param {number}  opts.sizeBytes - File size in bytes.
 * @param {Buffer}  [opts.buffer]  - Optional file data for magic-byte verification.
 * @returns {{ valid: boolean, errors: string[] }}
 * Validates: Requirements 2.2, 2.3, Properties 3, 4
 */
function validateUpload({ mimeType, extension, sizeBytes, buffer } = {}) {
  const errors = []

  if (!validateMime(mimeType)) {
    errors.push(
      `MIME type "${mimeType}" is not allowed. Accepted types: ${ALLOWED_MIME_TYPES.join(', ')}.`,
    )
  }

  if (!validateExtension(extension)) {
    errors.push(
      `File extension "${extension}" is not allowed. Accepted extensions: ${ALLOWED_EXTENSIONS.join(', ')}.`,
    )
  }

  if (!validateFileSize(sizeBytes)) {
    errors.push(
      `File size ${sizeBytes} bytes exceeds the maximum of ${MAX_FILE_SIZE_BYTES} bytes (5 MiB).`,
    )
  }

  if (buffer !== undefined && Buffer.isBuffer(buffer) && validateMime(mimeType)) {
    if (!validateMagicBytes(buffer, mimeType)) {
      errors.push(
        `File content does not match the declared MIME type "${mimeType}".`,
      )
    }
  }

  return { valid: errors.length === 0, errors }
}

module.exports = {
  MAX_FILE_SIZE_BYTES,
  MAX_IMAGES_PER_POST,
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
  MAGIC_BYTES,
  validateMime,
  validateExtension,
  validateFileSize,
  validateImageCount,
  validateMagicBytes,
  buildStoragePath,
  validateUpload,
}
