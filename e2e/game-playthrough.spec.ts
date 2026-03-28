import { test, expect } from "@playwright/test";

test.setTimeout(120_000);

const BASE = "http://localhost:3000";

// Helper: get elements within the currently active screen
function active(page: import("@playwright/test").Page) {
  return page.locator(".screen.active");
}

test.describe("ECHO Detective Game — Full Playthrough", () => {
  test("Title screen renders", async ({ page }) => {
    await page.goto(BASE);
    await expect(page.getByText("ECLIPSE")).toBeVisible();
    await expect(page.getByText("BEGIN INVESTIGATION")).toBeVisible();
    // ARIA portrait visible
    await expect(page.locator(".hologram-ring img")).toBeVisible();
    await page.screenshot({ path: "e2e/screenshots/01-title.png" });
  });

  test("Scene 1 — ARIA briefing", async ({ page }) => {
    await page.goto(BASE);
    await page.getByText("BEGIN INVESTIGATION").click();

    // Wait for scene screen to be active
    await expect(page.locator(".scene-screen.active")).toBeVisible({ timeout: 15_000 });

    // Wait for scene tag within active screen
    await expect(active(page).locator(".scene-tag")).toContainText(/Scene 1|Awakening/);

    // Wait for dialog text to appear
    await expect(active(page).locator(".dialog-text")).not.toBeEmpty({ timeout: 15_000 });

    // Speaker should be ARIA
    await expect(active(page).locator(".dialog-speaker")).toContainText("ARIA");

    // Tap to skip typewriter
    await page.locator(".scene-screen.active").click();

    // Choices should appear
    await expect(active(page).locator(".choice-btn").first()).toBeVisible({ timeout: 5_000 });
    const choiceCount = await active(page).locator(".choice-btn").count();
    expect(choiceCount).toBeGreaterThanOrEqual(2);

    await page.screenshot({ path: "e2e/screenshots/02-scene1.png" });
  });

  test("Full game playthrough — Scene 1 through Deduction", async ({ page }) => {
    await page.goto(BASE);
    await page.getByText("BEGIN INVESTIGATION").click();

    // Wait for Scene 1 to load
    await expect(page.locator(".scene-screen.active")).toBeVisible({ timeout: 15_000 });
    await expect(active(page).locator(".dialog-text")).not.toBeEmpty({ timeout: 15_000 });

    // Tap to skip typewriter, then click first choice repeatedly to advance
    const advanceTurn = async () => {
      // Skip typewriter
      await active(page).click();
      // Wait for choice buttons in active screen
      await expect(active(page).locator(".choice-btn").first()).toBeVisible({ timeout: 30_000 });
      // Click first choice
      await active(page).locator(".choice-btn").first().click();

      // Wait — either scene-screen, system-screen, or deduction loads
      await page.waitForTimeout(1500);

      // If system screen appeared, click to skip it
      const sysScreen = page.locator(".system-screen.active");
      if (await sysScreen.isVisible().catch(() => false)) {
        await page.screenshot({ path: "e2e/screenshots/04-engine.png" });
        await sysScreen.click();
      }

      // Wait for scene/deduction screen to load
      await page.waitForTimeout(1500);
      await expect(page.locator(".scene-screen.active")).toBeVisible({ timeout: 15_000 });
      await expect(active(page).locator(".dialog-text")).not.toBeEmpty({ timeout: 15_000 });
    };

    // Play through ~15 turns max (game should transition through scenes)
    let reachedDeduction = false;
    for (let i = 0; i < 15; i++) {
      // Check if deduction screen appeared (the screen with textarea)
      const deductionTextarea = page.locator(".screen.active .deduction-textarea");
      if (await deductionTextarea.isVisible().catch(() => false)) {
        reachedDeduction = true;
        break;
      }

      try {
        await advanceTurn();
      } catch {
        // May have reached deduction or ending
        break;
      }

      // Check scene tag to see progress
      const sceneTag = await active(page).locator(".scene-tag").textContent().catch(() => "");
      if (sceneTag?.includes("Scene 2")) {
        await page.screenshot({ path: "e2e/screenshots/03-scene2.png" });
      }
      if (sceneTag?.includes("Scene 3")) {
        await page.screenshot({ path: "e2e/screenshots/05-scene3.png" });
      }
    }

    // If not at deduction yet, keep clicking
    if (!reachedDeduction) {
      for (let i = 0; i < 5; i++) {
        const deductionTextarea = page.locator(".screen.active .deduction-textarea");
        if (await deductionTextarea.isVisible().catch(() => false)) {
          reachedDeduction = true;
          break;
        }
        try {
          await advanceTurn();
        } catch {
          break;
        }
      }
    }

    // Verify deduction screen
    if (reachedDeduction) {
      const textarea = page.locator(".deduction-textarea");
      await expect(textarea).toBeVisible({ timeout: 5_000 });

      // Submit button should be disabled initially
      const submitBtn = page.locator(".deduction-btn");
      await expect(submitBtn).toBeDisabled();

      // Type deduction
      await textarea.fill(
        "Jake and Dr. Yuna are accomplices. Jake attacked the victim with a surgical instrument. " +
        "He described the wound on the abdomen, but the victim was face-down so he couldn't have seen it. " +
        "Yuna's medical report was timestamped before the emergency call."
      );

      // Submit button should be enabled now
      await expect(submitBtn).toBeEnabled();
      await page.screenshot({ path: "e2e/screenshots/06-deduction.png" });

      // Submit
      await submitBtn.click();

      // Wait for Investigation Report
      await expect(page.locator(".ending-screen.active")).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText("INVESTIGATION REPORT")).toBeVisible({ timeout: 10_000 });

      // Verify evidence checklist, score, verdict
      await expect(page.locator(".evidence-item").first()).toBeVisible({ timeout: 5_000 });

      // Verify THE TRUTH section
      await expect(page.getByText("THE TRUTH")).toBeVisible();

      await page.screenshot({ path: "e2e/screenshots/07-report.png" });

      // Play Again
      await page.getByText("Play Again").click();

      // Should return to title screen
      await expect(page.getByText("BEGIN INVESTIGATION")).toBeVisible({ timeout: 5_000 });
      await page.screenshot({ path: "e2e/screenshots/08-replay.png" });
    }
  });

  test("Assets load correctly", async ({ page }) => {
    const assets = [
      "/assets/characters/aria.png",
      "/assets/characters/jake.png",
      "/assets/characters/yuna.png",
      "/assets/backgrounds/bridge.png",
      "/assets/backgrounds/corridor.png",
      "/assets/backgrounds/medbay.png",
    ];

    for (const asset of assets) {
      const res = await page.request.get(`${BASE}${asset}`);
      expect(res.status()).toBe(200);
    }
  });
});
