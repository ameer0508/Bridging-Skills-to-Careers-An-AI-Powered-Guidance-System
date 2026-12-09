import './setupEnv.js';
import assert from 'node:assert/strict';
import http from 'node:http';
import { ZodError } from 'zod';
import type { Request, Response } from 'express';
import { testEmailSchema } from '../validators/user.js';
import { errorHandler } from '../middlewares/errorHandler.js';
import logger from '../config/logger.js';
import app from '../app.js';
import User from '../models/User.js';
import { signAccessToken } from '../utils/jwt.js';

export async function runP0SecurityTests() {
  console.log('🧪 Running P0 Security Regression Tests...');

  // 1. testEmailSchema rejects arbitrary recipient field
  assert.equal(testEmailSchema.safeParse({}).success, true, 'empty body is valid');
  assert.equal(
    testEmailSchema.safeParse({ recipient: 'victim@example.com' }).success,
    false,
    'arbitrary recipient override must be rejected'
  );
  console.log('  ✓ testEmailSchema rejects arbitrary recipient');

  // 2. errorHandler redacts sensitive query parameters from req.originalUrl
  const logged: string[] = [];
  const origWarn = logger.warn.bind(logger);
  const origError = logger.error.bind(logger);
  logger.warn = ((msg: unknown) => {
    logged.push(String(msg));
    return logger;
  }) as typeof logger.warn;
  logger.error = ((msg: unknown) => {
    logged.push(String(msg));
    return logger;
  }) as typeof logger.error;

  const mockRes = () => {
    const res = {
      statusCode: 200,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };
    return res as unknown as Response;
  };

  try {
    const req1 = {
      method: 'POST',
      originalUrl: '/api/v1/auth/callback?code=secret_code_123&token=secret_tok_999',
    } as Request;
    errorHandler(new ZodError([]), req1, mockRes(), () => undefined);

    const req2 = {
      method: 'GET',
      originalUrl: '/api/v1/users/me?accessToken=jwt_leak_abc&refreshToken=ref_leak_xyz',
    } as Request;
    errorHandler(new Error('boom'), req2, mockRes(), () => undefined);

    const combined = logged.join('\n');
    assert.ok(!combined.includes('secret_code_123'), 'code param must be redacted');
    assert.ok(!combined.includes('secret_tok_999'), 'token param must be redacted');
    assert.ok(!combined.includes('jwt_leak_abc'), 'accessToken param must be redacted');
    assert.ok(!combined.includes('ref_leak_xyz'), 'refreshToken param must be redacted');
    assert.ok(combined.includes('REDACTED'), 'sanitized URL contains REDACTED');
  } finally {
    logger.warn = origWarn;
    logger.error = origError;
  }
  console.log('  ✓ errorHandler redacts sensitive query parameters in req.originalUrl');

  // 3. POST /api/v1/users/me/notifications/test rejects recipient and enforces per-user rate limit
  const user = await User.create({
    fullName: 'P0 Security User',
    email: `p0_sec_${Date.now()}@example.com`,
    passwordHash: 'hashed',
    role: 'user',
  });
  const token = signAccessToken(user._id.toString(), 'user');

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
  try {
    const addr = server.address() as { port: number };
    const base = `http://127.0.0.1:${addr.port}/api/v1`;

    // Attempt with arbitrary recipient -> 400 VALIDATION_ERROR (counts toward rate limit or blocked by validate)
    const badRes = await fetch(`${base}/users/me/notifications/test`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ recipient: 'victim@example.com' }),
    });
    assert.equal(badRes.status, 400, 'arbitrary recipient must return 400');

    // Remaining 4 allowed requests succeed (200), 6th hits per-user rate limit (429)
    for (let i = 0; i < 4; i++) {
      const okRes = await fetch(`${base}/users/me/notifications/test`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      assert.equal(okRes.status, 200, `request ${i + 2} within limit should return 200`);
    }

    const limitedRes = await fetch(`${base}/users/me/notifications/test`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    assert.equal(limitedRes.status, 429, '6th request must be rate limited with 429');
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
  console.log('  ✓ /users/me/notifications/test rejects arbitrary recipient and enforces per-user rate limit');
  console.log('✅ P0 Security Regression Tests Passed');
}
