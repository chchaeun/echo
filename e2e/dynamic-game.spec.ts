import { test, expect, Page } from "@playwright/test";

test.setTimeout(180_000); // 3 min per test — generation takes time

const BASE = "http://localhost:3000";

// Helper: active screen
function active(page: Page) {
  return page.locator(".screen.active");
}

// Helper: generate a game from concept input
async function generateGame(page: Page, concept: string) {
  await page.goto(BASE);

  // Should start on concept input screen
  const textarea = page.locator(".deduction-textarea").first();
  await expect(textarea).toBeVisible({ timeout: 5_000 });

  // Type concept
  await textarea.fill(concept);

  // Click GENERATE MYSTERY
  const btn = page.getByText("GENERATE MYSTERY");
  await expect(btn).toBeEnabled();
  await btn.click();

  // Wait for generation loading screen
  await expect(page.locator(".loading-spinner").first()).toBeVisible({ timeout: 5_000 });

  // Wait for title screen (generation complete) — up to 120s
  await expect(page.getByText("BEGIN INVESTIGATION")).toBeVisible({ timeout: 120_000 });
}

// Helper: advance through one game turn
async function advanceTurn(page: Page) {
  // Skip typewriter by clicking
  await active(page).click();

  // Wait for choice buttons
  await expect(active(page).locator(".choice-btn").first()).toBeVisible({ timeout: 30_000 });

  // Click first choice
  await active(page).locator(".choice-btn").first().click();

  // Wait for content to process
  await page.waitForTimeout(2000);

  // If system screen appeared, click to skip
  const sysScreen = page.locator(".system-screen.active");
  if (await sysScreen.isVisible().catch(() => false)) {
    await sysScreen.click();
    await page.waitForTimeout(1500);
  }

  // Wait for scene screen to load
  await expect(page.locator(".scene-screen.active")).toBeVisible({ timeout: 15_000 });
  await expect(active(page).locator(".dialog-text")).not.toBeEmpty({ timeout: 15_000 });
}

// ─────────────────────────────────────────────
// TESTS
// ─────────────────────────────────────────────

test.describe("V2 Dynamic Game — Concept Input", () => {
  test("Concept input screen renders with correct elements", async ({ page }) => {
    await page.goto(BASE);

    // Should show concept input screen
    await expect(page.getByText("Create your mystery")).toBeVisible();
    await expect(page.getByText("GENERATE MYSTERY")).toBeVisible();

    // Button should be disabled with empty textarea
    const btn = page.getByText("GENERATE MYSTERY");
    await expect(btn).toBeDisabled();

    await page.screenshot({ path: "e2e/screenshots/v2-01-concept.png" });
  });

  test("Button stays disabled for short concepts (< 10 chars)", async ({ page }) => {
    await page.goto(BASE);

    const textarea = page.locator(".deduction-textarea").first();
    await textarea.fill("Short");

    const btn = page.getByText("GENERATE MYSTERY");
    await expect(btn).toBeDisabled();
  });

  test("Button enables when concept is >= 10 characters", async ({ page }) => {
    await page.goto(BASE);

    const textarea = page.locator(".deduction-textarea").first();
    await textarea.fill("A long enough concept for mystery generation");

    const btn = page.getByText("GENERATE MYSTERY");
    await expect(btn).toBeEnabled();
  });
});

test.describe("V2 Dynamic Game — Generation Pipeline", () => {
  test("Generation pipeline completes and transitions to title screen", async ({ page }) => {
    await generateGame(page, "Sabotage on a deep-sea research station");

    // Title screen should show generated title (not ECLIPSE which is v1)
    const titleEl = page.locator(".game-title");
    const titleText = await titleEl.textContent();
    expect(titleText).toBeTruthy();
    expect(titleText).not.toBe("ECLIPSE");

    // Should show NPC count and scene info
    await expect(page.getByText(/characters/)).toBeVisible();
    await expect(page.getByText(/scenes/)).toBeVisible();

    await page.screenshot({ path: "e2e/screenshots/v2-02-generated.png" });
  });
});

test.describe("V2 Dynamic Game — Full Playthrough", () => {
  test("Full playthrough: generate → play → deduce → score", async ({ page }) => {
    await generateGame(page, "Poisoning at a 1920s jazz club");

    // Record generated title
    const generatedTitle = await page.locator(".game-title").textContent();
    expect(generatedTitle).toBeTruthy();

    // Click BEGIN INVESTIGATION
    await page.getByText("BEGIN INVESTIGATION").click();

    // Wait for scene to load
    await expect(page.locator(".scene-screen.active")).toBeVisible({ timeout: 15_000 });
    await expect(active(page).locator(".dialog-text")).not.toBeEmpty({ timeout: 15_000 });

    // Verify scene tag has content
    const sceneTag = await active(page).locator(".scene-tag").textContent();
    expect(sceneTag).toBeTruthy();
    expect(sceneTag!.length).toBeGreaterThan(0);

    // Verify dialog text is non-empty
    const dialogText = await active(page).locator(".dialog-text").textContent();
    expect(dialogText).toBeTruthy();
    expect(dialogText!.length).toBeGreaterThan(0);

    // Verify NPC speaker name is visible
    await expect(active(page).locator(".dialog-speaker")).toBeVisible();

    await page.screenshot({ path: "e2e/screenshots/v2-03-scene1.png" });

    // Play through turns until deduction
    let reachedDeduction = false;
    const speakerNames = new Set<string>();

    for (let i = 0; i < 20; i++) {
      // Check for deduction screen
      const deductionTextarea = page.locator(".screen.active .deduction-textarea");
      if (await deductionTextarea.isVisible().catch(() => false)) {
        reachedDeduction = true;
        break;
      }

      // Record speaker names
      const speaker = await active(page).locator(".dialog-speaker").textContent().catch(() => "");
      if (speaker) speakerNames.add(speaker);

      try {
        await advanceTurn(page);
      } catch {
        // May have reached deduction or ending
        break;
      }

      // Screenshot scene transitions
      const tag = await active(page).locator(".scene-tag").textContent().catch(() => "");
      if (tag && i < 5) {
        await page.screenshot({ path: `e2e/screenshots/v2-scene-${i}.png` });
      }
    }

    // Final check for deduction screen
    if (!reachedDeduction) {
      const deductionTextarea = page.locator(".screen.active .deduction-textarea");
      if (await deductionTextarea.isVisible().catch(() => false)) {
        reachedDeduction = true;
      }
    }

    // Verify deduction screen
    expect(reachedDeduction).toBe(true);

    if (reachedDeduction) {
      const textarea = page.locator(".deduction-textarea");
      await expect(textarea).toBeVisible({ timeout: 5_000 });

      // Submit button should be disabled initially
      const submitBtn = page.locator(".deduction-btn");
      await expect(submitBtn).toBeDisabled();

      // Type deduction referencing NPCs
      const npcNames = Array.from(speakerNames).join(", ");
      await textarea.fill(
        `I believe the culprit is responsible for this crime. The timeline inconsistency and evidence found at the scene point to ${npcNames || "the suspect"}. The motive was clear from the cross-examination.`
      );

      await expect(submitBtn).toBeEnabled();

      await page.screenshot({ path: "e2e/screenshots/v2-04-deduction.png" });

      // Submit
      await submitBtn.click();

      // Wait for Investigation Report
      await expect(page.locator(".ending-screen.active")).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText("INVESTIGATION REPORT")).toBeVisible({ timeout: 10_000 });

      // Verify score is visible (a number rendered in the ending screen)
      const scoreEl = page.locator(".ending-screen.active").locator("text=/^\\d+$/").first();
      await expect(scoreEl).toBeVisible({ timeout: 5_000 });
      const scoreText = await scoreEl.textContent();
      const score = parseInt(scoreText || "0");
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);

      // Verify evidence checklist
      await expect(page.locator(".evidence-item").first()).toBeVisible({ timeout: 5_000 });

      // Verify THE TRUTH section
      await expect(page.getByText("THE TRUTH")).toBeVisible();

      await page.screenshot({ path: "e2e/screenshots/v2-05-report.png" });
    }
  });
});

test.describe("V2 Dynamic Game — Play Again / Replay", () => {
  test("Play Again returns to concept input", async ({ page }) => {
    await generateGame(page, "Theft at a space casino");

    // Start game
    await page.getByText("BEGIN INVESTIGATION").click();
    await expect(page.locator(".scene-screen.active")).toBeVisible({ timeout: 15_000 });
    await expect(active(page).locator(".dialog-text")).not.toBeEmpty({ timeout: 15_000 });

    // Play through quickly to deduction
    for (let i = 0; i < 20; i++) {
      const deductionTextarea = page.locator(".screen.active .deduction-textarea");
      if (await deductionTextarea.isVisible().catch(() => false)) break;
      try {
        await advanceTurn(page);
      } catch {
        break;
      }
    }

    // Submit deduction
    const textarea = page.locator(".deduction-textarea");
    if (await textarea.isVisible().catch(() => false)) {
      await textarea.fill("The butler did it with a wrench in the library. The evidence clearly shows it.");
      await page.locator(".deduction-btn").click();

      // Wait for ending screen
      await expect(page.locator(".ending-screen.active")).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText("INVESTIGATION REPORT")).toBeVisible({ timeout: 10_000 });

      // Click Play Again
      await page.getByText("Play Again").click();

      // Should return to concept input
      await expect(page.getByText("Create your mystery")).toBeVisible({ timeout: 5_000 });
      await expect(page.getByText("GENERATE MYSTERY")).toBeVisible();

      await page.screenshot({ path: "e2e/screenshots/v2-06-playagain.png" });
    }
  });

  test("Replay Same Mystery restarts with same title", async ({ page }) => {
    await generateGame(page, "Murder in a haunted lighthouse");

    // Record the generated title
    const generatedTitle = await page.locator(".game-title").textContent();

    // Start game
    await page.getByText("BEGIN INVESTIGATION").click();
    await expect(page.locator(".scene-screen.active")).toBeVisible({ timeout: 15_000 });
    await expect(active(page).locator(".dialog-text")).not.toBeEmpty({ timeout: 15_000 });

    // Play through to deduction
    for (let i = 0; i < 20; i++) {
      const deductionTextarea = page.locator(".screen.active .deduction-textarea");
      if (await deductionTextarea.isVisible().catch(() => false)) break;
      try {
        await advanceTurn(page);
      } catch {
        break;
      }
    }

    // Submit deduction
    const textarea = page.locator(".deduction-textarea");
    if (await textarea.isVisible().catch(() => false)) {
      await textarea.fill("I think the ghost keeper did it based on the clues found throughout the investigation.");
      await page.locator(".deduction-btn").click();

      // Wait for ending screen
      await expect(page.locator(".ending-screen.active")).toBeVisible({ timeout: 30_000 });

      // Click Replay Same Mystery
      const replayBtn = page.getByText("Replay Same Mystery");
      if (await replayBtn.isVisible().catch(() => false)) {
        await replayBtn.click();

        // Should go to title screen with SAME generated title
        await expect(page.getByText("BEGIN INVESTIGATION")).toBeVisible({ timeout: 5_000 });
        const replayTitle = await page.locator(".game-title").textContent();
        expect(replayTitle).toBe(generatedTitle);
      }
    }
  });
});

test.describe("V2 Dynamic Game — Different Concepts", () => {
  test("Different concepts produce different games", async ({ page }) => {
    // Generate game A
    await generateGame(page, "Theft in a cyberpunk megacorp");
    const titleA = await page.locator(".game-title").textContent();

    // Go back to concept input
    await page.goto(BASE);

    // Generate game B
    await generateGame(page, "Murder on a Victorian train");
    const titleB = await page.locator(".game-title").textContent();

    // Titles should be different
    expect(titleA).not.toBe(titleB);
  });
});

test.describe("V2 Dynamic Game — Edge Cases", () => {
  test("Empty concept input keeps button disabled", async ({ page }) => {
    await page.goto(BASE);

    const btn = page.getByText("GENERATE MYSTERY");
    await expect(btn).toBeDisabled();
  });

  test("Very short concept (< 10 chars) keeps button disabled", async ({ page }) => {
    await page.goto(BASE);

    const textarea = page.locator(".deduction-textarea").first();
    await textarea.fill("abc");
    await expect(page.getByText("GENERATE MYSTERY")).toBeDisabled();
  });
});
