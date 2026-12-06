import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blockedDuring, readExtras, readLayout } from '../src/lib/floorPlan.js';

test('readLayout keeps floor and a valid maintenance block', () => {
  const layout = readLayout({ x: 1, z: 2, shape: 'double', kind: 'bed', seats: 2, floor: 1, blockedFrom: '2026-12-12', blockedUntil: '2026-12-14' });
  assert.equal(layout?.floor, 1);
  assert.equal(layout?.blockedFrom, '2026-12-12');
  // An inverted range is dropped rather than blocking forever.
  const inverted = readLayout({ x: 1, z: 2, shape: 'single', kind: 'bed', seats: 1, blockedFrom: '2026-12-14', blockedUntil: '2026-12-12' });
  assert.equal(inverted?.blockedFrom, undefined);
});

test('blockedDuring treats the block as whole days', () => {
  const layout = readLayout({ x: 0, z: 0, shape: 'square', seats: 4, blockedFrom: '2026-12-12', blockedUntil: '2026-12-14' });
  assert.equal(blockedDuring(layout, '2026-12-14T14:00:00Z', '2026-12-15T11:00:00Z'), true);
  assert.equal(blockedDuring(layout, '2026-12-15T00:00:00Z', '2026-12-16T11:00:00Z'), false);
  assert.equal(blockedDuring(layout, '2026-12-10T14:00:00Z', '2026-12-12T11:00:00Z'), true);
  assert.equal(blockedDuring(layout, '2026-12-10T14:00:00Z', '2026-12-11T11:00:00Z'), false);
});

test('readExtras drops malformed areas and features', () => {
  const extras = readExtras({
    floors: ['Ground floor', '', '1st floor'],
    areas: [
      { id: 'a1', name: 'Room 1', x: 0, z: 0, width: 4, depth: 3, type: 'room', floor: 0 },
      { id: 'a2', name: 'Bad', x: 0, z: 0, width: -1, depth: 3 },
    ],
    features: [
      { id: 'f1', type: 'door', x: 1, z: 1 },
      { id: 'f2', type: 'elevator', x: 1, z: 1 },
    ],
  });
  assert.deepEqual(extras.floors, ['Ground floor', '1st floor']);
  assert.equal(extras.areas.length, 1);
  assert.equal(extras.features.length, 1);
});
