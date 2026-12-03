import './setupEnv.js';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import CareerService from '../services/CareerService.js';
import PortfolioService from '../services/PortfolioService.js';
import GithubRepositoryProof, {
  GITHUB_PROOF_RULES,
  languageShares,
  mapLanguagesToSkills,
  parseGithubRepoUrl
} from '../services/GithubRepositoryProof.js';
import { checkLiveCall } from '../config/costPolicy.js';
import RecalculationRun from '../models/RecalculationRun.js';
import { EVIDENCE_POINTS } from '../services/EvidenceCalculator.js';
import { ensureFakeAiService } from './helpers/fakeAiService.js';
import { startHttpHarness, resumeForm, type HttpHarness } from './helpers/httpHarness.js';

/**
 * Project-based skill proof from public GitHub repositories (docs/SCORING.md section 15).
 * GitHub is never contacted: every request goes to a stub that answers like the REST API.
 */

const [FIRST] = EVIDENCE_POINTS.projects;
const today = new Date().toISOString().slice(0, 10);
const FLAG = 'SKILLBRIDGE_ENABLE_GITHUB_REST_PUBLIC';
const PUSHED_AT = '2026-11-20T10:00:00Z';

type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | 'network_error';
interface Repo {
  meta?: Reply;
  languages?: Reply;
}

/** A fake api.github.com: repositories by "owner/repo", and a log of every request made. */
function fakeGithub() {
  const repos = new Map<string, Repo>();
  const requests: Array<{ url: string; headers: Record<string, string> }> = [];
  const respond = (reply: Reply): Response => {
    if (reply === 'network_error') throw new TypeError('fetch failed');
    return new Response(reply.body === undefined ? '' : JSON.stringify(reply.body), { status: reply.status, headers: { 'content-type': 'application/json', ...(reply.headers ?? {}) } });
  };
  const stub = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const url = String(input instanceof Request ? input.url : input);
    requests.push({ url, headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    const match = url.match(/^https:\/\/api\.github\.com\/repos\/([^/]+)\/([^/]+)(\/languages)?$/);
    assert.ok(match, `unexpected request ${url}`);
    const repo = repos.get(`${decodeURIComponent(match[1])}/${decodeURIComponent(match[2])}`.toLowerCase());
    if (!repo) return respond({ status: 404, body: { message: 'Not Found' } });
    return respond((match[3] ? repo.languages : repo.meta) ?? { status: 404, body: { message: 'Not Found' } });
  }) as typeof fetch;
  const publicRepo = (fullName: string, languages: Record<string, number>, extra: Record<string, unknown> = {}): Repo => ({
    meta: { status: 200, body: { full_name: fullName, private: false, fork: false, pushed_at: PUSHED_AT, ...extra } },
    languages: { status: 200, body: languages }
  });
  return { repos, requests, stub, publicRepo };
}

async function waitForResume(h: HttpHarness, token: string) {
  await new Promise(r => setTimeout(r, 150));
  for (let i = 0; i < 100; i++) {
    const current = (await h.api('GET', '/resumes/me', { token })).body.data.resume;
    if (current?.parsingStatus === 'completed') return;
    assert.notEqual(current?.parsingStatus, 'failed', current?.parsingError);
    await new Promise(r => setTimeout(r, 100));
  }
  assert.fail('resume was not processed in time');
}

export async function runGithubSkillProofTests() {
  console.log('🧪 Running GitHub Skill Proof Tests...');

  // === Link parsing ===========================================================================
  for (const [url, slug] of [
    ['https://github.com/sam/shop-api', 'sam/shop-api'],
    ['https://github.com/Sam/Shop-API/', 'Sam/Shop-API'],
    ['https://github.com/sam/shop-api.git', 'sam/shop-api'],
    ['https://www.github.com/sam/shop-api/tree/main/src', 'sam/shop-api'],
    ['https://github.com/sam/shop-api/blob/main/README.md', 'sam/shop-api'],
    ['https://github.com/sam/shop-api?tab=readme-ov-file#setup', 'sam/shop-api'],
    ['https://github.com/sam-k/my.site_v2', 'sam-k/my.site_v2']
  ]) {
    assert.equal(parseGithubRepoUrl(url)?.slug, slug, url);
  }
  assert.equal(parseGithubRepoUrl('https://github.com/Sam/Shop-API')?.key, parseGithubRepoUrl('https://github.com/sam/shop-api')?.key, 'names compare without case');
  for (const url of [
    'http://github.com/sam/shop-api',
    'https://github.com/sam',
    'https://github.com/',
    'https://gist.github.com/sam/abc123',
    'https://gitlab.com/sam/shop-api',
    'https://github.com.evil.example/sam/shop-api',
    'https://user:pass@github.com/sam/shop-api',
    'https://github.com:8443/sam/shop-api',
    'https://github.com/sam/shop-api/issues/3',
    'https://github.com/sam/shop-api/pulls',
    'https://github.com/sam/shop-api.git/tree/main',
    'https://github.com/orgs/acme/repositories',
    'https://github.com/settings/profile',
    'https://github.com/-sam/shop-api',
    'https://github.com/sam/..',
    'https://sam.github.io/shop-api',
    'github.com/sam/shop-api',
    'not a url',
    ''
  ]) {
    assert.equal(parseGithubRepoUrl(url), null, `rejected: ${url}`);
  }
  console.log('  ✓ Links: github.com/<owner>/<repo> with .git, /tree, /blob, query or fragment accepted; other hosts, http, profiles, gists, issues and reserved paths rejected');

  // === Language -> skill mapping ===============================================================
  const shares = languageShares({ TypeScript: 62000, CSS: 20000, HTML: 8000, Shell: 6000, Dockerfile: 2000, JavaScript: 2000, Bogus: -5 });
  assert.deepEqual(shares.map(l => [l.name, l.share]), [['TypeScript', 0.62], ['CSS', 0.2], ['HTML', 0.08], ['Shell', 0.06], ['Dockerfile', 0.02], ['JavaScript', 0.02]]);
  assert.deepEqual(
    mapLanguagesToSkills(shares).map(m => m.skill),
    ['TypeScript', 'CSS', 'HTML'],
    'Shell and Dockerfile are not lexicon aliases; JavaScript is under the 5% cutoff'
  );
  const mapped = (raw: Record<string, number>) => mapLanguagesToSkills(languageShares(raw)).map(m => m.skill);
  assert.deepEqual(mapped({ 'Jupyter Notebook': 900000, Python: 100000 }), ['Python'], 'a notebook is never read as a skill');
  assert.deepEqual(mapped({ 'C++': 50000, C: 30000, CMake: 20000 }), ['C++', 'C']);
  assert.deepEqual(mapped({ Go: 70000, Rust: 30000 }), ['Go', 'Rust'], 'ordinary-word names match with their exact casing');
  assert.deepEqual(mapped({ Vue: 60000, SCSS: 25000, Sass: 15000 }), ['Vue.js', 'Sass'], 'Vue -> Vue.js; SCSS and Sass are one skill');
  assert.equal(mapLanguagesToSkills(languageShares({ SCSS: 25000, Sass: 15000, Vue: 60000 })).find(m => m.skill === 'Sass')?.share, 0.4, 'shares of languages that are one skill add up');
  assert.deepEqual(mapped({ Python: 500 }), [], `fewer than ${GITHUB_PROOF_RULES.minBytes} bytes is not evidence, whatever the share`);
  assert.deepEqual(mapped({ Python: 96000, Java: 4000 }), ['Python'], 'a language under 5% is ignored');
  assert.deepEqual(mapped({ Python: 95000, Java: 5000 }), ['Python', 'Java'], 'exactly 5% counts');
  assert.deepEqual(languageShares({}), []);
  console.log('  ✓ Mapping: languages map to lexicon skills by name or alias only; under 5% or 1,000 bytes ignored; Jupyter Notebook, Shell and Dockerfile never map');

  // === Policy ==================================================================================
  const savedFlag = process.env[FLAG];
  delete process.env[FLAG];
  assert.equal(checkLiveCall('github_rest_public').reason, 'not_enabled', 'registered, APPROVED, and off until the operator switches it on');
  assert.equal(checkLiveCall('github_rest_public', { [FLAG]: 'true' }).allowed, true);
  GithubRepositoryProof.setFetchForTests(null);
  assert.equal(GithubRepositoryProof.policy().allowed, false, 'without a stub nothing is fetched in test mode, even when switched on');

  const gh = fakeGithub();
  gh.repos.set('sam/shop-api', gh.publicRepo('sam/shop-api', { TypeScript: 62000, CSS: 20000, HTML: 8000, Shell: 6000, Dockerfile: 2000, JavaScript: 2000 }));
  gh.repos.set('sam/weather-dash', gh.publicRepo('sam/weather-dash', { TypeScript: 90000, Python: 10000 }));
  gh.repos.set('sam/notebooks', gh.publicRepo('sam/notebooks', { 'Jupyter Notebook': 90000, Shell: 10000 }));
  gh.repos.set('sam/forked-ui', gh.publicRepo('sam/forked-ui', { Kotlin: 100000 }, { fork: true }));
  gh.repos.set('sam/limited', { meta: { status: 403, body: { message: 'API rate limit exceeded for 1.2.3.4.' }, headers: { 'x-ratelimit-remaining': '0' } } });
  gh.repos.set('sam/blocked', { meta: { status: 403, body: { message: 'Repository access blocked' } } });
  gh.repos.set('sam/too-many', { meta: { status: 429, body: { message: 'Too many requests' } } });
  gh.repos.set('sam/offline', { meta: 'network_error' });
  gh.repos.set('sam/broken', { meta: { status: 502, body: {} } });
  gh.repos.set('sam/lang-fail', { meta: { status: 200, body: { full_name: 'sam/lang-fail', fork: false, pushed_at: PUSHED_AT } }, languages: { status: 500 } });
  GithubRepositoryProof.setFetchForTests(gh.stub);

  await ensureFakeAiService();
  await CareerService.seedInitialTaxonomy();
  const h = await startHttpHarness();
  try {
    const alice = await h.registerUser('gh-alice');
    const bob = await h.registerUser('gh-bob');
    const add = (token: string, json: Record<string, unknown>) => h.api('POST', '/portfolio', { token, json: { completedOn: today, ...json } });
    const check = (token: string, id: string) => h.api('POST', `/portfolio/${id}/github-check`, { token });
    const skillsOf = async (token: string) => {
      const categories = (await h.api('GET', '/skills/me', { token })).body.data.categories as Record<string, any[]>;
      return Object.fromEntries(Object.values(categories).flat().map(s => [s.name, s]));
    };
    const githubEvidence = (skill: any, entryId: string) => skill?.evidences.find((e: any) => e.sourceType === 'github_repository' && e.sourceId === entryId);
    const entryById = async (token: string, id: string) => ((await h.api('GET', '/portfolio', { token })).body.data.entries as any[]).find(e => e.id === id);

    // --- Switched off by policy: nothing leaves, the entry says why ----------------------------
    const off = await add(alice.token, { title: 'Shop API', skills: ['React'], evidenceUrl: 'https://github.com/sam/shop-api' });
    assert.equal(off.status, 201);
    assert.equal(off.body.data.githubCheckQueued, false);
    assert.equal(off.body.data.entry.githubCheck.status, 'disabled_by_policy');
    const offCheck = await check(alice.token, off.body.data.entry.id);
    assert.equal(offCheck.status, 200);
    assert.equal(offCheck.body.data.status, 'disabled_by_policy');
    assert.deepEqual([offCheck.body.data.languages, offCheck.body.data.skillsAdded], [[], []]);
    assert.equal(gh.requests.length, 0, 'a refused call never reaches the network');
    assert.equal((await skillsOf(alice.token)).TypeScript, undefined);
    assert.equal((await h.api('DELETE', `/portfolio/${off.body.data.entry.id}`, { token: alice.token })).status, 200);
    console.log('  ✓ Policy: off by default; entry and endpoint report disabled_by_policy and no request is made');

    process.env[FLAG] = 'true';

    // --- Verified in the background after creating the entry ------------------------------------
    const created = await add(alice.token, { title: 'Shop API', skills: ['React', 'TypeScript'], visibility: 'shared', evidenceUrl: 'https://github.com/sam/shop-api/tree/main?tab=readme' });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.githubCheckQueued, true, 'the response does not wait for GitHub');
    const shopId = created.body.data.entry.id as string;
    const runsBefore = await RecalculationRun.countDocuments({ triggerRef: shopId });
    await PortfolioService.githubChecksIdle();
    assert.ok((await RecalculationRun.countDocuments({ triggerRef: shopId })) > runsBefore, 'the check triggers a recalculation');
    assert.deepEqual(gh.requests.map(r => r.url), ['https://api.github.com/repos/sam/shop-api', 'https://api.github.com/repos/sam/shop-api/languages']);
    for (const request of gh.requests) {
      assert.equal(request.headers['user-agent'], 'SkillBridge');
      assert.equal(request.headers.accept, 'application/vnd.github+json');
      assert.equal(request.headers.authorization, undefined, 'no token is ever sent');
    }

    const shop = await entryById(alice.token, shopId);
    assert.equal(shop.githubCheck.status, 'verified');
    assert.equal(shop.githubCheck.repo, 'sam/shop-api');
    assert.deepEqual(shop.githubCheck.skillsAdded, ['TypeScript', 'CSS', 'HTML']);
    assert.deepEqual(shop.githubCheck.languages[0], { name: 'TypeScript', bytes: 62000, share: 0.62 });
    assert.equal(shop.githubCheck.languages.length, 6, 'every language is reported, including those that did not count');
    assert.ok(!Number.isNaN(Date.parse(shop.githubCheck.checkedAt)));
    assert.equal(shop.skills.find((s: any) => s.skill === 'TypeScript').checkedOnGithub, true);
    assert.equal(shop.skills.find((s: any) => s.skill === 'React').checkedOnGithub, false, 'React is not a language GitHub reports');

    let skills = await skillsOf(alice.token);
    const css = githubEvidence(skills.CSS, shopId);
    assert.equal(css.verification, 'source_checked');
    assert.equal(css.label, 'sam/shop-api');
    assert.equal(css.description, 'Public GitHub repository sam/shop-api: 20% of code is CSS');
    assert.equal(css.points, FIRST, 'a skill the entry did not name is credited as a project once');
    assert.equal(new Date(css.observedAt).toISOString(), new Date(PUSHED_AT).toISOString(), 'dated when the repository was last pushed');
    assert.ok(css.recordedAt);
    assert.equal(skills.CSS.evidenceScore, FIRST, 'a skill new to the profile is created with the project points only');
    assert.equal(skills.HTML.evidenceScore, FIRST);
    const ts = githubEvidence(skills.TypeScript, shopId);
    assert.match(ts.description, /^Public GitHub repository sam\/shop-api: 62% of code is TypeScript\. Confirms this portfolio project/);
    assert.equal(ts.points, 0, 'the entry already credits TypeScript: the same project is not counted twice');
    assert.deepEqual([ts.duplicateOf, ts.duplicateReason], ['portfolio_entry', 'same_link']);
    assert.equal(skills.TypeScript.evidenceScore, FIRST);
    assert.equal(skills.Python, undefined);
    const share = (await h.api('PUT', '/portfolio/share', { token: alice.token, json: { enabled: true } })).body.data.share;
    const shared = (await h.api('GET', `/portfolio/shared/${share.token}`)).body.data.entries[0];
    assert.deepEqual(Object.keys(shared.githubCheck).sort(), ['checkedAt', 'languages', 'repo'], 'the public page shows the repository and its languages, nothing scored');
    assert.equal(shared.githubCheck.repo, 'sam/shop-api');
    console.log('  ✓ Verified: languages over the cutoff become github_repository / source_checked evidence with label, date and description; scores recalculated');

    // --- The explicit endpoint answers from the cache -------------------------------------------
    const requestsSoFar = gh.requests.length;
    const again = await check(alice.token, shopId);
    assert.equal(again.status, 200);
    assert.deepEqual(Object.keys(again.body.data).filter(k => k !== 'recalculation').sort(), ['checkedAt', 'languages', 'message', 'repo', 'skillsAdded', 'status']);
    assert.equal(again.body.data.status, 'verified');
    assert.equal(gh.requests.length, requestsSoFar, 'a repeat within the cache period does not ask GitHub again');
    skills = await skillsOf(alice.token);
    assert.equal(skills.CSS.evidences.filter((e: any) => e.sourceType === 'github_repository').length, 1, 'checking twice does not add evidence twice');

    // --- Another entry linking the same repository counts once ----------------------------------
    const copy = await add(alice.token, { title: 'Storefront rewrite', skills: ['React'], evidenceUrl: 'https://github.com/sam/shop-api.git' });
    const copyId = copy.body.data.entry.id as string;
    await PortfolioService.githubChecksIdle();
    skills = await skillsOf(alice.token);
    const cssCopy = githubEvidence(skills.CSS, copyId);
    assert.equal(cssCopy.points, 0);
    assert.deepEqual([cssCopy.duplicateOf, cssCopy.duplicateReason], ['portfolio_entry', 'same_link']);
    assert.equal(skills.CSS.evidenceScore, FIRST, 'one repository, one credit');
    assert.equal((await h.api('DELETE', `/portfolio/${copyId}`, { token: alice.token })).status, 200);
    console.log('  ✓ No double counting: the entry\'s own skills and a second entry linking the same repository add no points');

    // --- User isolation --------------------------------------------------------------------------
    const beforeIsolation = gh.requests.length;
    const stolen = await check(bob.token, shopId);
    assert.equal(stolen.status, 404);
    assert.equal(stolen.body.code ?? stolen.body.error?.code, 'PORTFOLIO_ENTRY_NOT_FOUND');
    assert.equal(gh.requests.length, beforeIsolation);
    assert.equal(Object.keys(await skillsOf(bob.token)).length, 0, 'nothing is credited to the other user');
    assert.equal((await check(bob.token, 'not-an-id')).status, 404);
    console.log('  ✓ Isolation: another user\'s entry cannot be checked (404) and gains them nothing');

    // --- Passing failures keep the last reading; lasting ones remove it --------------------------
    GithubRepositoryProof.resetForTests();
    gh.repos.set('sam/shop-api', { meta: { status: 429, body: { message: 'slow down' } } });
    const limited = await check(alice.token, shopId);
    assert.equal(limited.body.data.status, 'rate_limited');
    assert.deepEqual([limited.body.data.languages, limited.body.data.skillsAdded], [[], []], 'no invented data');
    assert.match(limited.body.data.message, /last successful check still counts/);
    assert.equal((await skillsOf(alice.token)).CSS.evidenceScore, FIRST, 'a rate limit does not remove evidence');
    assert.equal((await entryById(alice.token, shopId)).githubCheck.status, 'rate_limited', 'the last outcome is stored');

    GithubRepositoryProof.resetForTests();
    gh.repos.delete('sam/shop-api');
    const gone = await check(alice.token, shopId);
    assert.equal(gone.body.data.status, 'not_found_or_private');
    skills = await skillsOf(alice.token);
    assert.equal(skills.CSS, undefined, 'a repository that is gone or private no longer counts');
    assert.equal(githubEvidence(skills.TypeScript, shopId), undefined);
    assert.equal(skills.TypeScript.evidenceScore, FIRST, 'the entry\'s own credit is untouched');
    console.log('  ✓ Rate limit keeps the last reading (stored and reported honestly); 404 removes the evidence');

    // --- Every failure status ---------------------------------------------------------------------
    const statusFor = async (url: string) => {
      GithubRepositoryProof.resetForTests();
      const entry = await add(bob.token, { title: `Probe ${url.slice(-12)}`, skills: ['React'], evidenceUrl: url });
      await PortfolioService.githubChecksIdle();
      GithubRepositoryProof.resetForTests();
      const res = await check(bob.token, entry.body.data.entry.id);
      assert.equal(res.status, 200);
      await h.api('DELETE', `/portfolio/${entry.body.data.entry.id}`, { token: bob.token });
      return res.body.data;
    };
    assert.equal((await statusFor('https://github.com/sam/limited')).status, 'rate_limited', '403 with the rate-limit header');
    assert.equal((await statusFor('https://github.com/sam/blocked')).status, 'not_found_or_private', 'any other 403');
    assert.equal((await statusFor('https://github.com/sam/too-many')).status, 'rate_limited', '429');
    assert.equal((await statusFor('https://github.com/sam/no-such-repo')).status, 'not_found_or_private', '404');
    assert.equal((await statusFor('https://github.com/sam/offline')).status, 'unavailable', 'network error');
    assert.equal((await statusFor('https://github.com/sam/broken')).status, 'unavailable', '5xx');
    assert.equal((await statusFor('https://github.com/sam/lang-fail')).status, 'unavailable', 'languages request failed');
    const notebooks = await statusFor('https://github.com/sam/notebooks');
    assert.equal(notebooks.status, 'no_matching_skills');
    assert.equal(notebooks.languages.length, 2, 'the languages read are still reported');
    const fork = await statusFor('https://github.com/sam/forked-ui');
    assert.deepEqual([fork.status, fork.fork, fork.skillsAdded], ['no_matching_skills', true, []], 'a fork is not evidence of the user\'s work');
    const before = gh.requests.length;
    const notGithub = await statusFor('https://gitlab.com/sam/shop-api');
    assert.deepEqual([notGithub.status, notGithub.languages, notGithub.skillsAdded], ['not_github', [], []]);
    assert.equal(gh.requests.length, before, 'a link to another site is never fetched');
    assert.equal(Object.keys(await skillsOf(bob.token)).length, 0, 'no failed or empty check credited anything');
    console.log('  ✓ Statuses: 403 (rate limit / other), 429, 404, network error, 5xx, no recognised language, fork and non-GitHub links are reported as such');

    // --- SkillBridge's own request limit -------------------------------------------------------
    GithubRepositoryProof.resetForTests();
    const probe = await add(bob.token, { title: 'Limit probe', skills: ['React'], evidenceUrl: 'https://github.com/sam/no-such-repo' });
    await PortfolioService.githubChecksIdle();
    const probeId = probe.body.data.entry.id as string;
    // Failures are not cached, so every check asks again; a check may need two requests
    gh.repos.set('sam/no-such-repo', { meta: { status: 502 } });
    GithubRepositoryProof.resetForTests();
    const requestsBeforeBurst = gh.requests.length;
    const burst: string[] = [];
    for (let i = 0; i < 5; i++) burst.push((await check(bob.token, probeId)).body.data.status);
    assert.deepEqual(burst, ['unavailable', 'unavailable', 'unavailable', 'unavailable', 'rate_limited']);
    assert.equal(gh.requests.length - requestsBeforeBurst, 4, `no more than ${GITHUB_PROOF_RULES.perMinute} requests a minute leave SkillBridge`);
    await h.api('DELETE', `/portfolio/${probeId}`, { token: bob.token });
    console.log(`  ✓ Self-imposed limit: at most ${GITHUB_PROOF_RULES.perMinute} requests a minute; answers are cached`);

    // --- Changing the link or removing the entry removes its evidence ----------------------------
    GithubRepositoryProof.resetForTests();
    gh.repos.set('sam/shop-api', gh.publicRepo('sam/shop-api', { TypeScript: 62000, CSS: 20000, HTML: 8000, Shell: 6000, Dockerfile: 2000, JavaScript: 2000 }));
    await check(alice.token, shopId);
    assert.equal((await skillsOf(alice.token)).CSS.evidenceScore, FIRST, 'verified again');
    const moved = await h.api('PUT', `/portfolio/${shopId}`, { token: alice.token, json: { title: 'Shop API', skills: ['React', 'TypeScript'], completedOn: today, evidenceUrl: 'https://github.com/sam/notebooks' } });
    assert.equal(moved.status, 200);
    assert.equal(moved.body.data.entry.githubCheck, null, 'the old result is cleared at once');
    skills = await skillsOf(alice.token);
    assert.equal(skills.CSS, undefined, 'evidence read from the old repository is removed with the change');
    assert.equal(githubEvidence(skills.TypeScript, shopId), undefined);
    await PortfolioService.githubChecksIdle();
    assert.equal((await entryById(alice.token, shopId)).githubCheck.status, 'no_matching_skills', 'the new link is checked in the background');

    const same = await h.api('PUT', `/portfolio/${shopId}`, { token: alice.token, json: { title: 'Shop API', skills: ['React', 'TypeScript'], completedOn: today, evidenceUrl: 'https://github.com/sam/shop-api' } });
    assert.equal(same.body.data.githubCheckQueued, true);
    await PortfolioService.githubChecksIdle();
    assert.equal((await skillsOf(alice.token)).HTML.evidenceScore, FIRST);
    const sameRepo = await h.api('PUT', `/portfolio/${shopId}`, { token: alice.token, json: { title: 'Shop API (v2)', skills: ['React', 'TypeScript'], completedOn: today, evidenceUrl: 'https://github.com/Sam/Shop-API/tree/main' } });
    assert.equal(sameRepo.body.data.githubCheckQueued, false, 'another way of writing the same repository keeps the reading');
    assert.equal((await skillsOf(alice.token)).HTML.evidenceScore, FIRST);

    assert.equal((await h.api('DELETE', `/portfolio/${shopId}`, { token: alice.token })).status, 200);
    skills = await skillsOf(alice.token);
    assert.equal(skills.HTML, undefined, 'removing the entry removes the evidence it created');
    assert.equal(skills.TypeScript, undefined);
    console.log('  ✓ Changing the link to another repository or removing the entry removes the GitHub evidence; the same repository written differently keeps it');

    // --- The same project on the resume ---------------------------------------------------------
    const carol = await h.registerUser('gh-carol');
    const resume = [
      'Carol Candidate',
      'Email: carol.candidate@example.com',
      '',
      'Projects:',
      'Weather Dashboard',
      'Forecast viewer written in TypeScript. Code at github.com/sam/weather-dash',
      '',
      'Skills:',
      'TypeScript, React'
    ].join('\n');
    assert.ok([200, 201].includes((await h.api('POST', '/resumes/upload', { token: carol.token, form: resumeForm(resume) })).status));
    await waitForResume(h, carol.token);
    const tsBefore = (await skillsOf(carol.token)).TypeScript.evidenceScore;
    GithubRepositoryProof.resetForTests();
    const weather = await add(carol.token, { title: 'Forecast app', skills: ['React'], evidenceUrl: 'https://github.com/sam/weather-dash' });
    await PortfolioService.githubChecksIdle();
    skills = await skillsOf(carol.token);
    const tsResume = githubEvidence(skills.TypeScript, weather.body.data.entry.id);
    assert.deepEqual([tsResume.points, tsResume.duplicateOf, tsResume.duplicateReason], [0, 'resume_project', 'same_link'], 'the resume project links to the same repository');
    assert.equal(skills.TypeScript.evidenceScore, tsBefore, 'the resume project is not counted twice');
    assert.equal(githubEvidence(skills.Python, weather.body.data.entry.id).points, FIRST, 'Python, which the resume project did not credit, counts');

    // Reprocessing the resume keeps the GitHub evidence (it is rebuilt from the entry)
    assert.equal((await h.api('POST', '/resumes/reprocess', { token: carol.token })).status, 202);
    await waitForResume(h, carol.token);
    skills = await skillsOf(carol.token);
    assert.equal(skills.Python.evidences.filter((e: any) => e.sourceType === 'github_repository').length, 1, 'survives a new resume, once');
    assert.equal(skills.Python.evidenceScore, FIRST);
    console.log('  ✓ Resume: a resume project linking the same repository is credited once; the evidence survives a new resume');

    console.log('✅ GitHub Skill Proof Tests Passed\n');
  } finally {
    await h.close();
    GithubRepositoryProof.setFetchForTests(null);
    if (savedFlag === undefined) delete process.env[FLAG];
    else process.env[FLAG] = savedFlag;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    const mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    try {
      await runGithubSkillProofTests();
    } catch (err) {
      console.error('❌ GitHub Skill Proof Test Failed:', err);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
      await mongoServer.stop();
    }
  })();
}
