// node scripts/verify-live-agents.mjs checks the live entry points without sending prompts.
// --run opens a fresh visible browser for manual sign-in. Use only a dedicated paid QA
// account with no ongoing tasks or browser session. Runs may spend credits, create two
// private projects and a chat. No account data or session state is written by this script.
import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import assert from "node:assert/strict";

const live = "https://blackwhole.online";
const run = process.argv.includes("--run");
const browser = await chromium.launch({
  headless: !run,
  executablePath:
    process.env.CHROME_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
});
const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const workshop = live + "/worked-examples/pottery-workshop/index.html";
const terminal = run ? createInterface({ input: process.stdin, output: process.stdout }) : null;
const timeout = 12 * 60_000;
const checks = [
  {
    name: "Game Studio",
    path: "/agent/games",
    ready: (page) => button(page, "Build game"),
    async test(page) {
      const brief = page.getByPlaceholder(/Ask Black Whole to make/);
      await brief.fill(
        "Build an original 3D game called Ridge Relay. Use the bundled Three.js engine for a low-poly rover that collects three orbs. Show a Start game button. ArrowRight moves the rover and increases a visible Moves: 0 counter. Provide restart and touch controls. Save index.html, styles.css and game.js. Keep private.",
      );
      await button(page, "Build game").click();
      await page.waitForURL("**/agent/games/build/**");
      const game = page.frameLocator("iframe.gs-frame");
      const start = button(game, "Start game");
      await start.waitFor({ timeout });
      await start.click();
      const canvas = game.locator("canvas").first();
      await canvas.waitFor();
      assert(
        await canvas.evaluate((el) => el.width > 0 && el.height > 0 && !!el.getContext("webgl2")),
      );
      const before = await canvas.screenshot();
      await page.keyboard.press("ArrowRight");
      await game
        .getByText(/Moves:\s*1\b/i)
        .first()
        .waitFor();
      assert(!before.equals(await canvas.screenshot()), "The game frame did not change");
      await button(page, "Files").click();
      const paths = await page.getByLabel("Game source").locator("option").allTextContents();
      for (const file of ["index.html", "game.js", "styles.css"]) assert(paths.includes(file));
      await page.reload();
      await button(page, "Play").click();
      await start.waitFor();
    },
  },
  {
    name: "Studio",
    path: "/dashboard",
    ready: (page) => page.getByPlaceholder("Describe what you want to build..."),
    async test(page) {
      await page.getByLabel("Project type").selectOption("web");
      await page.getByLabel("Build mode").selectOption("build");
      await this.ready(page).fill(
        "Build a three-page website with Home, Trips and Contact. Use index.html, pages/trips.html and pages/contact.html. Create a coastal walking club with links named Home, Trips and Contact on every page. Trips has a Save walk button which shows Walk saved on click. Contact has the heading Contact. Keep private.",
      );
      await button(page, "Send").click();
      await page.waitForURL("**/workspace/**");
      const site = page.frameLocator('iframe[title="Live preview"]');
      const picker = page.getByLabel("Project page");
      await picker.waitFor({ timeout });
      const paths = await picker.locator("option").allTextContents();
      for (const path of ["index.html", "pages/trips.html", "pages/contact.html"])
        assert(paths.includes(path));
      await site.getByRole("link", { name: "Trips", exact: true }).first().click();
      await button(site, "Save walk").click();
      await site.getByText("Walk saved", { exact: true }).waitFor();
      await site.getByRole("link", { name: "Contact", exact: true }).first().click();
      await site.getByRole("heading", { name: "Contact", exact: true }).first().waitFor();
      await page.reload();
      await button(page, "Preview").first().click();
      await picker.selectOption("pages/trips.html");
      await button(site, "Save walk").waitFor();
    },
  },
  {
    name: "Superagent",
    path: "/agent/chat",
    ready: (page) => page.getByPlaceholder("Type a message..."),
    async test(page) {
      const take = button(page, "Take control");
      await take.waitFor();
      const composer = this.ready(page);
      await composer.fill(
        "Use browser_open to open " +
          workshop +
          ". Leave the page on Saturday for manual control. Do not interact with anything else. Tell me when it is open.",
      );
      await composer.press("Enter");
      await page.getByText(workshop, { exact: true }).last().waitFor({ timeout: 120000 });
      await take.click();
      const release = button(page, "Release to agent");
      await release.waitFor({ timeout: 120000 });
      try {
        await page
          .locator('iframe[title^="Live browser:"],img[alt="Current browser viewport"]')
          .first()
          .waitFor();
        const answer = await terminal.question(
          "Select Sunday in the remote computer. What does its class count say? ",
        );
        assert.equal(answer.trim(), "2 classes on Sunday.");
      } finally {
        await release.click();
        await take.waitFor();
      }
    },
  },
];
try {
  if (run) {
    const signIn = await context.newPage();
    await signIn.goto(live + "/auth", { waitUntil: "domcontentloaded" });
    const answer = await terminal.question(
      "Sign in to a dedicated QA account in Chrome. Type RUN to authorize three real agent tests that may use credits. ",
    );
    if (answer !== "RUN") throw new Error("Cancelled before submission");
    await signIn.close();
  }
  for (const check of checks) {
    const page = await context.newPage();
    page.setDefaultTimeout(35000);
    const auth = page.getByText("Already have an account?", { exact: false }).first();
    try {
      await page.goto(live + check.path, { waitUntil: "domcontentloaded" });
      await check.ready(page).or(auth).first().waitFor();
      if (await auth.isVisible()) {
        console.log(check.name, "BLOCKED — sign-in required");
        process.exitCode = 2;
        continue;
      }
      const url = new URL(page.url());
      assert(
        ["blackwhole.online", "app.blackwhole.online"].includes(url.hostname) &&
          url.protocol === "https:" &&
          url.pathname === check.path &&
          !url.search,
      );
      if (run) await check.test(page);
      console.log(check.name, run ? "PASS" : "Entry visible, no submission");
    } catch (error) {
      // Avoid emitting Playwright call logs with signed URLs or account content.
      console.log(
        check.name,
        "INCOMPLETE",
        error.name,
        String(error.stack)
          .split("\n")
          .find((line) => line.includes("verify-live-agents.mjs"))
          ?.trim(),
      );
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
} finally {
  terminal?.close();
  await browser.close();
}
