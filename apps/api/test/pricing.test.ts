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
