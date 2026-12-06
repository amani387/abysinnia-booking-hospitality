import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { rateLimit } from '../src/middleware/rateLimit.js';

function fakeRes() {
  const res = { statusCode: 200, headers: {} as Record<string, unknown>, body: undefined as unknown };
  return Object.assign(res, {
    setHeader(k: string, v: unknown) { res.headers[k] = v; },
    status(code: number) { res.statusCode = code; return this; },
    json(b: unknown) { res.body = b; return this; },
  });
}

test('blocks a client after the limit and tells it when to retry', () => {
  const limit = rateLimit({ windowMs: 60_000, max: 2, message: 'slow down' });
  const req = { ip: '1.2.3.4' } as Request;
  let passed = 0;
  for (let i = 0; i < 3; i++) limit(req, fakeRes() as unknown as Response, () => { passed++; });
  assert.equal(passed, 2);

  const res = fakeRes();
  limit(req, res as unknown as Response, () => { passed++; });
  assert.equal(res.statusCode, 429);
  assert.ok(Number(res.headers['Retry-After']) > 0);
});

test('counts each client separately', () => {
  const limit = rateLimit({ windowMs: 60_000, max: 1, message: 'slow down' });
  let passed = 0;
  for (const ip of ['a', 'b', 'c']) limit({ ip } as Request, fakeRes() as unknown as Response, () => { passed++; });
  assert.equal(passed, 3);
});
