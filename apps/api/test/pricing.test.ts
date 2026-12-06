import assert from 'node:assert/strict';
import { test } from 'node:test';
import { priceReservation } from '../src/lib/pricing.js';

test('stays are charged per night with fee and VAT on top', () => {
  const p = priceReservation(1000, 'stay', '2026-12-10T14:00:00Z', '2026-12-13T11:00:00Z');
  assert.equal(p.units, 3);
  assert.equal(p.subtotal, 3000);
  assert.equal(p.serviceFee, 210);
  assert.equal(p.vat, 482); // 15% of 3210 = 481.5, rounded
  assert.equal(p.total, 3000 + 210 + 482);
});

test('a same-day stay is still one night', () => {
  assert.equal(priceReservation(500, 'stay', '2026-12-10T10:00:00Z', '2026-12-10T18:00:00Z').units, 1);
});

test('dine spots are charged once whatever the time span', () => {
  const p = priceReservation(300, 'dine', '2026-12-10T18:00:00Z', '2026-12-10T21:00:00Z');
  assert.equal(p.units, 1);
  assert.equal(p.subtotal, 300);
});

test('flexible refunds in full until 24 h before check-in', async () => {
  const { refundFor } = await import('../src/lib/pricing.js');
  assert.equal(refundFor('flexible', 12305, 25), 12305);
  assert.equal(refundFor('flexible', 12305, 23), 0);
  assert.equal(refundFor(undefined, 1000, 48), 1000);
});

test('moderate refunds in full from 5 days out, half from 24 h', async () => {
  const { refundFor } = await import('../src/lib/pricing.js');
  assert.equal(refundFor('moderate', 1000, 130), 1000);
  assert.equal(refundFor('moderate', 1000, 30), 500);
  assert.equal(refundFor('moderate', 1000, 10), 0);
});

test('non-refundable never refunds', async () => {
  const { refundFor } = await import('../src/lib/pricing.js');
  assert.equal(refundFor('non_refundable', 1000, 500), 0);
});
