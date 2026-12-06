import assert from 'node:assert/strict';
import { test } from 'node:test';
import { base32Decode, base32Encode, totpAt, verifyTotp } from '../src/lib/totp.js';
import { maskEmail } from '../src/lib/mailer.js';

// RFC 6238 appendix B, SHA-1 secret "12345678901234567890".
const SECRET = base32Encode(Buffer.from('12345678901234567890'));

test('base32 round-trips', () => {
  assert.equal(base32Decode(SECRET).toString(), '12345678901234567890');
});

test('matches the RFC 6238 vectors (last 6 digits)', () => {
  assert.equal(totpAt(SECRET, Math.floor(59 / 30)), '287082');
  assert.equal(totpAt(SECRET, Math.floor(1111111109 / 30)), '081804');
  assert.equal(totpAt(SECRET, Math.floor(1234567890 / 30)), '005924');
});

test('accepts one step of drift and rejects others', () => {
  const now = 1234567890_000;
  assert.ok(verifyTotp(SECRET, totpAt(SECRET, Math.floor(now / 30000) - 1), now));
  assert.ok(!verifyTotp(SECRET, totpAt(SECRET, Math.floor(now / 30000) - 3), now));
  assert.ok(!verifyTotp(SECRET, 'abc123', now));
});

test('masks emails', () => {
  assert.equal(maskEmail('selamawit@gmail.com'), 'sel***@gmail.com');
  assert.equal(maskEmail('ab@x.et'), 'a***@x.et');
});
