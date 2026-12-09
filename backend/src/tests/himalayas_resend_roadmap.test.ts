import './setupEnv.js';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { HimalayasProvider } from '../services/opportunities/HimalayasProvider.js';
import EmailNotificationService from '../services/EmailNotificationService.js';
import EmailDeliveryLog from '../models/EmailDeliveryLog.js';
import env from '../config/env.js';
import { Career } from '../models/Career.js';
import { Recommendation } from '../models/Recommendation.js';
import CareerService from '../services/CareerService.js';
import { ensureFakeAiService } from './helpers/fakeAiService.js';
import { startHttpHarness } from './helpers/httpHarness.js';

export async function runHimalayasResendRoadmapTests() {
  console.log('🧪 Running Himalayas, Resend & Roadmap Fingerprint Tests...');

  // 1. Himalayas normalization, expired filtering, salaryPeriod preservation, guid dedup, 429 handling
  const hp = new HimalayasProvider();
  const futureEpoch = Math.floor(Date.now() / 1000) + 86400;
  const pastEpoch = Math.floor(Date.now() / 1000) - 86400;

  assert.equal(
    hp.normalizeJob({
      title: 'Expired Role',
      guid: 'g-expired',
      applicationLink: 'https://himalayas.app/jobs/expired',
      expiryDate: pastEpoch,
    }),
    null,
    'expired listings are excluded'
  );

  const valid = hp.normalizeJob({
    title: 'Backend Node.js Engineer',
    companyName: 'RemoteCo',
    employmentType: 'Full Time',
    minSalary: 50,
    maxSalary: 70,
    salaryPeriod: 'hourly',
    currency: 'USD',
    locationRestrictions: ['India'],
    pubDate: Math.floor(Date.now() / 1000) - 3600,
    expiryDate: futureEpoch,
    applicationLink: 'https://himalayas.app/companies/remoteco/jobs/backend?utm_source=api',
    guid: 'https://himalayas.app/companies/remoteco/jobs/backend',
    description: '<p>Build REST APIs in TypeScript and Docker.</p>',
  });
  assert.ok(valid);
  assert.equal(valid.applicationUrl, 'https://himalayas.app/companies/remoteco/jobs/backend?utm_source=api');
  assert.equal(valid.salary?.period, 'hourly', 'salaryPeriod is preserved, never assumed annual');
  assert.equal(valid.provider, 'himalayas');

  // Mock fetch for pagination, dedup, Bearer auth, and 429 Retry-After
  const origFetch = globalThis.fetch;
  const origHimalayasKey = process.env.HIMALAYAS_API_KEY;
  const origEnableHimalayas = process.env.SKILLBRIDGE_ENABLE_HIMALAYAS;
  try {
    delete process.env.SKILLBRIDGE_ENABLE_HIMALAYAS;
    assert.equal((await hp.healthCheck()).status, 'DOWN', 'Himalayas fails closed when enable flag is off');
    await assert.rejects(() => hp.search({ keywords: 'node' }), /refused/i);

    process.env.SKILLBRIDGE_ENABLE_HIMALAYAS = 'true';
    process.env.HIMALAYAS_API_KEY = 'test_hml_key_redacted';
    assert.match((await hp.healthCheck()).message || '', /authenticated Bearer tier/i);

    let calls = 0;
    globalThis.fetch = (async (url: string | URL, init?: { headers?: Record<string, string> }) => {
      calls++;
      const s = String(url);
      const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;
      assert.equal(authHeader, 'Bearer test_hml_key_redacted', 'sends Bearer key in Authorization header');
      assert.ok(!s.includes('test_hml_key_redacted'), 'key never appears in URL');
      assert.ok(s.includes('country=IN') && s.includes('worldwide=true') && s.includes('employment_type=INTERN'));
      if (calls === 2) {
        return new Response('rate limit', { status: 429, headers: { 'retry-after': '42' } });
      }
      return new Response(
        JSON.stringify({
          totalCount: 2,
          jobs: [
            {
              title: 'Intern Engineer',
              guid: 'dup-guid-1',
              applicationLink: 'https://himalayas.app/jobs/1',
              expiryDate: futureEpoch,
            },
            {
              title: 'Intern Engineer Duplicate',
              guid: 'dup-guid-1',
              applicationLink: 'https://himalayas.app/jobs/1',
              expiryDate: futureEpoch,
            },
          ],
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const deduped = await hp.search({ keywords: 'node', country: 'IN', worldwide: true, employmentType: 'INTERN', page: 1 });
    assert.equal(deduped.length, 1, 'duplicate guids are deduplicated');

    await assert.rejects(
      () => hp.search({ keywords: 'node', country: 'IN', worldwide: true, employmentType: 'INTERN', page: 2 }),
      /429.*42s/
    );
  } finally {
    globalThis.fetch = origFetch;
    if (origHimalayasKey === undefined) delete process.env.HIMALAYAS_API_KEY;
    else process.env.HIMALAYAS_API_KEY = origHimalayasKey;
    if (origEnableHimalayas === undefined) delete process.env.SKILLBRIDGE_ENABLE_HIMALAYAS;
    else process.env.SKILLBRIDGE_ENABLE_HIMALAYAS = origEnableHimalayas;
  }
  console.log('  ✓ Himalayas normalization, dedup, expiry filtering, salaryPeriod preservation, and 429 handling verified');

  // 2. Resend notification preferences, unconfigured fallback & idempotency, plus Roadmap fingerprint auto-rebuild
  await ensureFakeAiService();
  await CareerService.seedInitialTaxonomy();
  const h = await startHttpHarness();
  try {
    const user = await h.registerUser('sync-tester');
    const origResendKey = env.RESEND_API_KEY;
    const origEnableResend = process.env.SKILLBRIDGE_ENABLE_RESEND;
    const origFetch2 = globalThis.fetch;
    try {
      env.RESEND_API_KEY = '';
      const settings1 = await h.api('GET', '/users/me/notifications/settings', { token: user.token });
      assert.equal(settings1.status, 200);
      assert.equal(settings1.body.data.configured, false);

      const updPrefs = await h.api('PUT', '/users/me/notifications/settings', {
        token: user.token,
        json: { aiTips: true, careerDigest: false },
      });
      assert.equal(updPrefs.status, 200);
      assert.equal(updPrefs.body.data.preferences.aiTips, true);
      assert.equal(updPrefs.body.data.preferences.careerDigest, false);

      const send1 = await EmailNotificationService.sendForEvent({
        userId: user.userId,
        category: 'emailAlerts',
        eventId: 'evt-unique-1',
        subject: 'Test Alert',
        htmlBody: '<p>Alert</p>',
        textBody: 'Alert',
      });
      assert.equal(send1.status, 'skipped_unconfigured');

      // Duplicate eventId returns existing log without inserting another document
      const sendDup = await EmailNotificationService.sendForEvent({
        userId: user.userId,
        category: 'emailAlerts',
        eventId: 'evt-unique-1',
        subject: 'Test Alert',
        htmlBody: '<p>Alert</p>',
        textBody: 'Alert',
      });
      assert.equal(sendDup.status, 'skipped_unconfigured');
      assert.equal(await EmailDeliveryLog.countDocuments({ userId: new mongoose.Types.ObjectId(user.userId), eventId: 'evt-unique-1' }), 1);

      // Preference enforcement & transient 503 retry + delivery status sync with mocked Resend API
      process.env.SKILLBRIDGE_ENABLE_RESEND = 'true';
      env.RESEND_API_KEY = 're_test_mock_only';
      const skippedPref = await EmailNotificationService.sendForEvent({
        userId: user.userId,
        category: 'careerDigest', // disabled above
        eventId: 'evt-digest-skipped',
        subject: 'Digest',
        htmlBody: '<p>Digest</p>',
        textBody: 'Digest',
      });
      assert.equal(skippedPref.status, 'skipped_preference');

      let resendCalls = 0;
      globalThis.fetch = (async (url: string | URL) => {
        resendCalls++;
        const u = String(url);
        if (u.endsWith('/emails') && resendCalls === 1) {
          return new Response(JSON.stringify({ message: 'Service Unavailable' }), { status: 503 });
        }
        if (u.endsWith('/emails')) {
          return new Response(JSON.stringify({ id: 'msg_test_123' }), { status: 200 });
        }
        return new Response(JSON.stringify({ last_event: 'delivered' }), { status: 200 });
      }) as typeof fetch;

      const retriedOk = await EmailNotificationService.sendForEvent({
        userId: user.userId,
        category: 'aiTips',
        eventId: 'evt-retry-ok',
        subject: 'AI Insight',
        htmlBody: '<p>Insight</p>',
        textBody: 'Insight',
      });
      assert.equal(retriedOk.status, 'accepted');
      assert.equal(retriedOk.providerMessageId, 'msg_test_123');
      assert.equal(resendCalls, 2, 'retried once after 503 and succeeded');

      const synced = await EmailNotificationService.syncDeliveryStatus('msg_test_123');
      assert.equal(synced, 'delivered');
    } finally {
      env.RESEND_API_KEY = origResendKey;
      if (origEnableResend === undefined) delete process.env.SKILLBRIDGE_ENABLE_RESEND;
      else process.env.SKILLBRIDGE_ENABLE_RESEND = origEnableResend;
      globalThis.fetch = origFetch2;
    }
    console.log('  ✓ Resend preferences persistence, retry on 503, delivery sync, and eventId idempotency verified');

    // 3. Roadmap fingerprint auto-rebuild & progress preservation
    const career = await Career.findOne({ title: 'AI Engineer' }).lean();
    assert.ok(career);
    await Recommendation.create({
      userId: new mongoose.Types.ObjectId(user.userId),
      careerId: career._id,
      title: 'Master Python Foundations',
      description: 'Learn core Python syntax and tooling.',
      category: 'Learning Resources',
      priority: 'High',
      priorityScore: 90,
      targetSkill: 'Python',
      status: 'active',
    });

    const rm1 = await h.api('GET', `/roadmap/${career._id}`, { token: user.token });
    assert.equal(rm1.status, 200);
    const firstItemId = rm1.body.data.roadmap.phases[0].items[0]._id;
    const fp1 = rm1.body.data.roadmap.contextFingerprint;
    assert.ok(fp1 && fp1.includes(String(career._id)));

    // Complete item 1
    await h.api('PATCH', `/roadmap/${career._id}/items/${firstItemId}/status`, {
      token: user.token,
      json: { status: 'completed' },
    });

    // Updating career domain bumps profileRevision -> next GET /roadmap/:careerId auto-rebuilds & preserves completed work!
    await h.api('PUT', '/users/me', {
      token: user.token,
      json: { primaryCareerDomain: 'Artificial Intelligence & Machine Learning', targetRole: 'AI Engineer' },
    });

    const rm2 = await h.api('GET', `/roadmap/${career._id}`, { token: user.token });
    assert.equal(rm2.status, 200);
    assert.notEqual(rm2.body.data.roadmap.contextFingerprint, fp1, 'contextFingerprint updated after profileRevision increment');
    const keptItem = rm2.body.data.roadmap.phases.flatMap((p: any) => p.items).find((i: any) => i.title === 'Master Python Foundations');
    assert.equal(keptItem.status, 'completed', 'completed progress preserved across auto-rebuild');
    console.log('  ✓ Roadmap fingerprint auto-rebuild & completed progress preservation verified');

    // 4. Role-specific Verify Skills context endpoint (AI Engineer -> Cloud DevOps Engineer)
    const verifyAi = await h.api('GET', '/skills/assessments/context', { token: user.token });
    assert.equal(verifyAi.status, 200);
    assert.equal(verifyAi.body.data.hasCareerContext, true);
    assert.equal(verifyAi.body.data.targetCareer.title, 'AI Engineer');
    assert.ok(verifyAi.body.data.skills.some((s: any) => s.skill === 'Python' && s.verificationStatus === 'missing'));

    const devopsCareer = await Career.findOne({ title: 'Cloud DevOps Engineer' }).lean();
    assert.ok(devopsCareer);
    await h.api('PUT', '/users/me', {
      token: user.token,
      json: { primaryCareerDomain: 'Cloud & DevOps', targetRole: 'Cloud DevOps Engineer', targetCareerId: devopsCareer._id.toString() },
    });
    const verifyDevops = await h.api('GET', '/skills/assessments/context', { token: user.token });
    assert.equal(verifyDevops.status, 200);
    assert.equal(verifyDevops.body.data.targetCareer.title, 'Cloud DevOps Engineer');
    assert.ok(verifyDevops.body.data.skills.some((s: any) => s.skill === 'Docker' || s.skill === 'Kubernetes'));
    console.log('  ✓ Dynamic role-specific Verify Skills context switching verified');
  } finally {
    await h.close();
  }

  console.log('✅ Himalayas, Resend & Roadmap Fingerprint Tests Passed');
}

if (process.argv[1]?.includes('himalayas_resend_roadmap.test')) {
  runHimalayasResendRoadmapTests()
    .then(() => process.exit(0))
    .catch(err => {
      console.error(err);
      process.exit(1);
    });
}
