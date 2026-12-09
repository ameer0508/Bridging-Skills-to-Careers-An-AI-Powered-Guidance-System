import './setupEnv.js';
import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../app.js';
import { Career } from '../models/Career.js';
import { CareerReadiness } from '../models/CareerReadiness.js';
import User from '../models/User.js';
import AuthService from '../services/AuthService.js';
import CareerService from '../services/CareerService.js';
import { registerSchema } from '../validators/auth.js';

export async function runP1FunctionalTests() {
  console.log('🧪 Running P1 Functional Regression Tests...');

  await CareerService.seedInitialTaxonomy();

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));

  try {
    const addr = server.address() as { port: number };
    const base = `http://127.0.0.1:${addr.port}/api/v1`;

    const call = async (
      path: string,
      method = 'GET',
      body?: unknown,
      headers: Record<string, string> = {}
    ) => {
      const hdrs: Record<string, string> = { ...headers };
      let payload: string | undefined;
      if (body !== undefined) {
        hdrs['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
      }
      const res = await fetch(`${base}${path}`, { method, headers: hdrs, body: payload });
      const json = await res.json().catch(() => ({}));
      return { status: res.status, headers: res.headers, body: json as Record<string, any> };
    };

    // 1. Invalid registration scenarios (schema validation)
    assert.equal(
      registerSchema.safeParse({ fullName: 'Test User', email: 'not-an-email', password: 'Password123!' }).success,
      false,
      'invalid email must fail registration validation'
    );
    assert.equal(
      registerSchema.safeParse({ fullName: 'Test User', email: `p1_short_${Date.now()}@example.com`, password: '123' }).success,
      false,
      'short password must fail registration validation'
    );

    // 2. Register, login, cookie-based refresh & cookie-based logout
    const authService = new AuthService();
    const email = `p1_func_${Date.now()}@example.com`;
    const password = 'ValidPassword!2026';
    await authService.register('P1 Tester', email, password);
    const loginData = await authService.login(email, password);
    const accessToken = loginData.accessToken;
    const refresh1 = loginData.refreshToken;

    // Cookie-based refresh with empty body {}
    const cookieRefresh = await call(
      '/auth/refresh',
      'POST',
      {},
      { Cookie: `sb-refresh-token=${refresh1}` }
    );
    assert.equal(cookieRefresh.status, 200, 'cookie-based refresh with empty body must succeed');
    const refresh2 = cookieRefresh.body.data.refreshToken as string;
    assert.notEqual(refresh2, refresh1, 'refresh token must rotate');

    // Missing both body and cookie -> 400
    const missingRefresh = await call('/auth/refresh', 'POST', {});
    assert.equal(missingRefresh.status, 400, 'missing refresh token in body and cookie must return 400');

    // Cookie-based logout revokes refresh2
    const cookieLogout = await call(
      '/auth/logout',
      'POST',
      {},
      { Cookie: `sb-refresh-token=${refresh2}` }
    );
    assert.equal(cookieLogout.status, 200, 'cookie-based logout with empty body must succeed');

    const afterLogout = await call('/auth/refresh', 'POST', { refreshToken: refresh2 });
    assert.equal(afterLogout.status, 401, 'revoked token cannot be refreshed after cookie logout');
    console.log('  ✓ Auth registration validation, cookie-based refresh rotation, and cookie-based logout verified');

    // 3. Target career synchronization (targetCareerId-only update, clearing targetRole, and 0-5 readiness persistence)
    const careers = await Career.find({}).limit(2).lean();
    assert.ok(careers.length >= 2, 'need at least 2 seeded careers');
    const careerA = careers[0];
    const careerB = careers[1];

    const userDoc = await User.findOne({ email }).select('profileRevision').lean();
    const rev0 = userDoc?.profileRevision ?? 0;

    // Update targetCareerId alone (no targetRole in body) -> syncs targetRole, increments profileRevision, persists 0-5 readiness
    const updCareer = await call(
      '/users/me',
      'PUT',
      { targetCareerId: careerA._id.toString() },
      { Authorization: `Bearer ${accessToken}` }
    );
    assert.equal(updCareer.status, 200);
    assert.equal(updCareer.body.data.targetRole, careerA.title, 'targetRole synced from targetCareerId');

    const userAfterA = await User.findOne({ email }).select('profileRevision targetCareerId targetRole').lean();
    assert.equal(userAfterA?.profileRevision, rev0 + 1, 'profileRevision incremented on targetCareerId change');

    // Add 1 unrelated skill so ReadinessService evaluates all careers (including 0-5 low-score careers)
    await call(
      '/users/me',
      'PUT',
      { skills: ['Public Speaking'] },
      { Authorization: `Bearer ${accessToken}` }
    );
    const readinessA = await CareerReadiness.findOne({
      userId: userAfterA?._id,
      careerId: careerA._id,
    }).lean();
    assert.ok(readinessA !== null, 'readiness record must be persisted even for 0-5 low scores');
    assert.ok(readinessA.overallScore >= 0 && readinessA.overallScore <= 5, '0-skill user has 0-5 score');

    // Switch to careerB
    const updCareerB = await call(
      '/users/me',
      'PUT',
      { targetCareerId: careerB._id.toString() },
      { Authorization: `Bearer ${accessToken}` }
    );
    assert.equal(updCareerB.status, 200);
    assert.equal(updCareerB.body.data.targetRole, careerB.title);

    // Clear targetRole -> clears targetCareerId and increments profileRevision
    const clearRole = await call(
      '/users/me',
      'PUT',
      { targetRole: '' },
      { Authorization: `Bearer ${accessToken}` }
    );
    assert.equal(clearRole.status, 200);
    const userCleared = await User.findOne({ email }).select('profileRevision targetCareerId targetRole').lean();
    assert.equal(userCleared?.targetRole, '');
    assert.equal(userCleared?.targetCareerId ?? null, null);
    assert.equal(userCleared?.profileRevision, rev0 + 4, 'profileRevision incremented on targetRole clear');
    console.log('  ✓ Target career sync (targetCareerId update, clearing targetRole, and 0-5 readiness persistence) verified');
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }

  console.log('✅ P1 Functional Regression Tests Passed');
}
