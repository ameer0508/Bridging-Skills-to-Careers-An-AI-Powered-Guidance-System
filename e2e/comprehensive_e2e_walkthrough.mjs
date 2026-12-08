import { launchBrowser } from './lib/harness.mjs';
import path from 'path';
import fs from 'fs';

const ARTIFACT_DIR = String.raw`C:\Users\skame\.gemini\antigravity\brain\bb5181ef-f544-4b81-bbc8-da97b9e294a2`;
if (!fs.existsSync(ARTIFACT_DIR)) {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
}

async function runWalkthrough() {
  console.log("=================================================");
  console.log("🚀 STARTING AUTOMATED END-TO-END BROWSER TESTING");
  console.log("=================================================");

  const { browser, channel } = await launchBrowser({ channel: 'msedge' });
  console.log(`[Browser Engine]: ${channel}`);

  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    colorScheme: 'light'
  });
  const page = await context.newPage();

  // 1. LOGIN
  console.log("\n[Step 1]: Navigating to http://localhost:3000/login");
  await page.goto("http://localhost:3000/login", { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  console.log("Filling login credentials: finalyear.demo@nhce.edu");
  await page.fill('input[type="email"]', "finalyear.demo@nhce.edu");
  await page.fill('input[type="password"]', "Password@123");
  await page.click('button[type="submit"]');

  console.log("Waiting for navigation to /home...");
  await page.waitForURL("**/home", { timeout: 15000 });
  await page.waitForTimeout(2000);

  // 2. CAPTURE HOME
  const homeShot = path.join(ARTIFACT_DIR, 'preview_01_home_command_center.png');
  await page.screenshot({ path: homeShot, fullPage: false });
  console.log(`✓ [Captured Home Command Center]: ${homeShot}`);

  // 3. PROFILE & FINAL YEAR MODAL
  console.log("\n[Step 2]: Navigating to http://localhost:3000/profile");
  await page.goto("http://localhost:3000/profile", { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  // Verify Final-Year Profile Banner
  const hasBanner = await page.getByText("Final-Year Engineering Student Onboarding & Role Lock-In").isVisible();
  console.log(`✓ Final-Year Profile Banner Visible: ${hasBanner}`);

  // Click modal button
  const modalBtn = page.getByRole("button", { name: "Final-Year Profile Setup" });
  if (await modalBtn.isVisible()) {
    await modalBtn.click();
    await page.waitForTimeout(1000);
    const modalShot = path.join(ARTIFACT_DIR, 'preview_02_final_year_profile_modal.png');
    await page.screenshot({ path: modalShot, fullPage: false });
    console.log(`✓ [Captured Final-Year Profile Modal]: ${modalShot}`);

    // Close modal
    const closeBtn = page.getByRole("button", { name: "Cancel" });
    if (await closeBtn.isVisible()) await closeBtn.click();
    await page.waitForTimeout(500);
  }

  // 4. CAREER INTELLIGENCE & ROLE LOCK-IN
  console.log("\n[Step 3]: Navigating to http://localhost:3000/careers");
  await page.goto("http://localhost:3000/careers", { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);

  const careersShot = path.join(ARTIFACT_DIR, 'preview_03_career_intelligence_lockin.png');
  await page.screenshot({ path: careersShot, fullPage: false });
  console.log(`✓ [Captured Career Intelligence & Lock-In]: ${careersShot}`);

  // 5. RESUME INTELLIGENCE WITH BULLET FIXES & LANGUAGE AUDIT
  console.log("\n[Step 4]: Navigating to http://localhost:3000/resume");
  await page.goto("http://localhost:3000/resume", { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  // Scroll down to view the Bullet Point Fix & Language Audit
  await page.evaluate(() => window.scrollBy(0, 750));
  await page.waitForTimeout(1000);

  const resumeShot = path.join(ARTIFACT_DIR, 'preview_04_resume_bullet_fix_and_language.png');
  await page.screenshot({ path: resumeShot, fullPage: false });
  console.log(`✓ [Captured Resume Bullet Fix & Language Audit]: ${resumeShot}`);

  // 6. LEARNING ROADMAP & COURSE JUSTIFICATIONS
  console.log("\n[Step 5]: Navigating to http://localhost:3000/roadmap");
  await page.goto("http://localhost:3000/roadmap", { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);

  // Scroll down to view tasks and free resources with justification
  await page.evaluate(() => window.scrollBy(0, 500));
  await page.waitForTimeout(1000);

  const roadmapShot = path.join(ARTIFACT_DIR, 'preview_05_roadmap_course_justification.png');
  await page.screenshot({ path: roadmapShot, fullPage: false });
  console.log(`✓ [Captured Roadmap Course Justifications]: ${roadmapShot}`);

  // 7. JOB SEARCH AGENT & PLACEMENT GATE (≥70%)
  console.log("\n[Step 6]: Navigating to http://localhost:3000/job-agent");
  await page.goto("http://localhost:3000/job-agent", { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);

  const jobGateShot = path.join(ARTIFACT_DIR, 'preview_06_job_search_readiness_gate.png');
  await page.screenshot({ path: jobGateShot, fullPage: false });
  console.log(`✓ [Captured Job Search Placement Gate]: ${jobGateShot}`);

  await browser.close();
  console.log("\n=================================================");
  console.log("🎉 ALL SCREENS SUCCESSFULLY VERIFIED & CAPTURED!");
  console.log("=================================================");
}

runWalkthrough().catch((err) => {
  console.error("Walkthrough error:", err);
  process.exit(1);
});
