// Every screen in the sidebar is reached by clicking its link, renders without falling into the
// error boundary, and administrator-only entries stay hidden from other users. Run with
//   E2E_TEST_FILE=./tests/navigation.mjs node run.mjs
import { Reporter, completeOnboarding, expect, launchBrowser, register, watch } from '../lib/harness.mjs';

const PASSWORD = 'Password123!';
// The sidebar holds the seven core pages and four tools. The other pages are no longer in it but
// keep their addresses; DIRECT lists them and checks that each still opens.
const ENTRIES = [
  ['/home', 'Home'],
  ['/resume', 'My profile & resume'],
  ['/skills', 'Skills'],
  ['/careers', 'Careers'],
  ['/roadmap', 'Roadmap'],
  ['/interview-agent', 'Interview prep'],
  ['/job-agent', 'Jobs'],
  ['/career-lab', 'Career Lab'],
  ['/portfolio', 'Portfolio'],
  ['/exams', 'Exam practice'],
  ['/ai', 'Assistant'],
];
const DIRECT = [
  '/recommendations',
  '/readiness',
  '/activity',
  '/analytics',
  '/market',
  '/market/salaries',
  '/resume-language',
  '/career-domains',
  '/applications',
  '/application-outcomes',
  '/employer-postings',
  '/orchestrator',
  '/profile',
];

export async function run({ webUrl, apiUrl }) {
  const t = new Reporter();
  const { browser, channel } = await launchBrowser();
  console.log(`[e2e] browser channel: ${channel}`);
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const log = watch(page, apiUrl);
  try {
    await t.step('register a synthetic student', async () => {
      await register(page, webUrl, 'Navigation Tester', `navigation.${Date.now()}@example.com`, PASSWORD);
      await completeOnboarding(page, 'Data Analyst');
    });

    for (const [path, label] of ENTRIES) {
      await t.step(`sidebar → ${label}`, async () => {
        const link = page.locator(`aside a[href="${path}"], nav a[href="${path}"]`).filter({ hasText: new RegExp(`^\\s*${label.replace(/[.*+?^${}()|[\]\\&]/g, '\\$&')}\\s*$`) }).first();
        expect(await link.isVisible(), `no visible sidebar link "${label}"`);
        await link.click();
        await page.waitForURL((u) => new URL(u).pathname === path, { timeout: 15_000 });
        await page.waitForTimeout(1200);
        expect((await page.getByTestId('error-boundary').count()) === 0, `${path} fell into the error boundary`);
        expect(!/Something went wrong/.test(await page.locator('body').innerText()), `${path} shows "Something went wrong"`);
      });
    }

    await t.step('pages outside the sidebar still open by their address', async () => {
      const broken = [];
      for (const path of DIRECT) {
        await page.goto(webUrl + path);
        await page.waitForTimeout(1500);
        if ((await page.getByTestId('error-boundary').count()) > 0 || /Something went wrong/.test(await page.locator('body').innerText())) broken.push(path);
        if (new URL(page.url()).pathname !== path) broken.push(`${path} → ${new URL(page.url()).pathname}`);
      }
      expect(broken.length === 0, `did not open: ${broken.join(', ')}`);
      return `${DIRECT.length} addresses open`;
    });

    await t.step('administrator-only entries are hidden from a student', async () => {
      expect((await page.locator('a[href="/ai-observability"]').count()) === 0, 'AI Observability is shown to a student');
      await page.goto(`${webUrl}/employer-postings`);
      await page.getByRole('tab', { name: 'Openings' }).waitFor({ timeout: 10_000 });
      expect((await page.getByRole('tab', { name: 'Review reports' }).count()) === 0, 'the review tab is shown to a student');
    });

    await t.step('no page errors while navigating', async () => {
      const pageErrors = log.console.filter((c) => c.startsWith('PAGEERROR'));
      expect(pageErrors.length === 0, `page errors: ${pageErrors.slice(0, 4).join(' | ')}`);
    });
  } finally {
    await browser.close();
  }
  console.log(`\nSUMMARY ${t.results.length - t.failures}/${t.results.length} passed`);
  return t.failures;
}
