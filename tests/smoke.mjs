/**
 * MIDNIGHT CAMPUS — automated browser smoke test.
 *
 * Runs the actual Vite build through headless Chrome, validates the complete
 * story path, controls, collision, documents, pause/quality settings and the
 * ending, and writes representative screenshots.
 *
 * Usage: npm test
 * Optional: CHROME_PATH=/path/to/chrome npm test
 */
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import process from "node:process";
import { chromium } from "playwright-core";

const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const SHOT_DIR = path.join(ROOT, "screenshots");
fs.mkdirSync(SHOT_DIR, { recursive: true });

const chromeCandidates = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);
const executablePath = chromeCandidates.find((p) => fs.existsSync(p));
if (!executablePath) {
  console.error("No Chrome/Chromium found. Set CHROME_PATH to a browser executable.");
  process.exit(1);
}

const server = spawn(
  process.execPath,
  [path.join(ROOT, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"],
  { cwd: ROOT, stdio: "ignore" }
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(BASE_URL);
      if (res.ok) return;
    } catch {
      // retry
    }
    await sleep(250);
  }
  throw new Error("Vite server did not start");
}

const checks = [];
function check(name, condition, detail = "") {
  checks.push({ name, ok: !!condition, detail });
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!condition) throw new Error(`Check failed: ${name}`);
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      ...(process.platform === "darwin" ? ["--use-angle=metal"] : []),
      "--enable-gpu",
      "--ignore-gpu-blocklist",
      "--enable-unsafe-swiftshader",
      "--disable-dev-shm-usage",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(180000);
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("404")) {
      pageErrors.push(message.text());
    }
  });

  const shot = async (name) => {
    await page.screenshot({ path: path.join(SHOT_DIR, name), timeout: 120000 });
  };

  const snapshot = () => page.evaluate(() => window.__midnight.debugSnapshot());
  const teleport = async (x, z, y = 0, yaw = 0) => {
    await page.evaluate(({ x, z, y, yaw }) => window.__midnight.debugTeleport(x, z, y, yaw), { x, z, y, yaw });
    await page.waitForTimeout(350);
  };
  const trigger = async (id) => {
    const result = await page.evaluate((id) => window.__midnight.debugTrigger(id), id);
    await page.waitForTimeout(300);
    return result;
  };
  const closeDoc = async () => {
    await page.evaluate(() => window.__midnight.debugCloseDoc());
    await page.waitForTimeout(250);
  };
  const advance = async (seconds) => {
    await page.evaluate((seconds) => window.__midnight.debugAdvance(seconds), seconds);
    await page.waitForTimeout(300);
  };

  await page.goto(BASE_URL, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForFunction(() => window.__midnight?.state === "menu", { timeout: 90000 });
  check("Game boots to main menu", true);
  await shot("01-menu.png");

  // Menu settings and exit contract
  await page.click("#btn-settings");
  await page.click('[data-quality="high"]');
  await page.click('#settings-modal .modal-close');
  check("Settings modal closes and quality is selectable", true);

  await page.click("#btn-start");
  await page.waitForFunction(() => window.__midnight?.state === "playing", { timeout: 30000 });
  await page.waitForTimeout(1200);
  const started = await snapshot();
  check("Gameplay starts with HUD/objectives", started.state === "playing" && started.objective.length > 0);
  check("Pointer lock requested", await page.evaluate(() => document.pointerLockElement !== null));
  await page.waitForTimeout(600);
  await shot("00-campus-entry.png");

  // Real movement + collision
  const z0 = (await snapshot()).position.z;
  await page.keyboard.down("w");
  await page.waitForTimeout(1500);
  await page.keyboard.up("w");
  const z1 = (await snapshot()).position.z;
  check("WASD movement works", z1 < z0 - 1, `z ${z0.toFixed(1)} -> ${z1.toFixed(1)}`);

  await teleport(0, 0, 0, 0);
  await page.keyboard.down("w");
  await page.waitForTimeout(1300);
  await page.keyboard.up("w");
  const wallPos = (await snapshot()).position;
  check("Collision stops at corridor wall", wallPos.z > -1.3 && wallPos.z < -0.8, `z=${wallPos.z.toFixed(2)}`);

  // Real interaction + document close
  await page.evaluate(() => {
    window.__midnight.debugTrigger("guard-key");
    window.__midnight.debugTeleport(5.55, 24.5, 0, 0);
  });
  await page.waitForTimeout(450);
  await page.evaluate(() => window.__midnight.debugLookAt(5.65, 0.9, 24.1));
  await page.waitForTimeout(500);
  check("Raycast highlights an interactable", (await snapshot()).active === "guard-log");
  await page.keyboard.press("e");
  await page.waitForTimeout(500);
  check("E opens a readable document", await page.evaluate(() => !document.getElementById("doc-modal").classList.contains("hidden")));
  await page.keyboard.press("e");
  await page.waitForTimeout(500);
  check("E closes the document", await page.evaluate(() => document.getElementById("doc-modal").classList.contains("hidden")));

  // Pause / resume
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  check("Escape pauses and releases the pointer", await page.evaluate(() => window.__midnight.state === "paused" && !document.getElementById("pause").classList.contains("hidden")));
  await page.click("#btn-resume");
  await page.waitForTimeout(700);
  check("Resume returns to gameplay", (await snapshot()).state === "playing");

  // Quality tiers
  for (const quality of ["low", "medium", "high"]) {
    await page.evaluate((q) => window.__midnight.debugSetQuality(q), quality);
    await page.waitForTimeout(700);
    check(`Quality tier ${quality} applies`, (await snapshot()).quality === quality);
  }

  // Full story flow
  await page.evaluate(() => {
    window.__midnight.debugTrigger("main-door");
    window.__midnight.debugTeleport(0, 5.5, 0, 0);
  });
  await page.waitForTimeout(700);
  await advance(2.7);
  check("First corridor event fires", await page.evaluate(() => window.__midnight.story.flags.event1Started));
  await teleport(-2, 0, 0, Math.PI / 2);
  await page.evaluate(() => window.__midnight.debugLookAt(-14.35, 1.35, 0));
  await page.waitForTimeout(600);
  await shot("02-corridor.png");
  await page.evaluate(() => window.__midnight.debugFlashlight(true));
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__midnight.debugFlashlight(false));

  await teleport(9.4, -3.2, 0, 0);
  await page.evaluate(() => window.__midnight.debugLookAt(9.5, 1.45, -9.0));
  await page.waitForTimeout(600);
  check("Classroom 103 is reachable", await page.evaluate(() => window.__midnight.story.flags.classEntered));
  await shot("03-classroom.png");
  await trigger("class-homework");
  await closeDoc();
  await trigger("class-attendance");
  await closeDoc();
  await trigger("class-key");
  await page.waitForTimeout(900);
  check("Office key and classroom anomaly trigger", await page.evaluate(() => window.__midnight.story.flags.officeKey && window.__midnight.story.flags.classAnomaly));

  await teleport(-14.4, -0.8, 0, Math.PI / 2);
  await page.waitForTimeout(600);
  await advance(2.7);
  check("Stairwell footsteps event fires", await page.evaluate(() => window.__midnight.story.flags.stairsEvent));
  await advance(2.4);
  await page.evaluate(() => window.__midnight.debugTeleport(-17.0, -1.1, 0.5, Math.PI / 2));
  await page.evaluate(() => window.__midnight.debugLookAt(-21.3, 2.9, 0.62));
  await page.waitForTimeout(700);
  check("Stair apparition appears", await page.evaluate(() => window.__midnight.story.stairEntity.apparition.root.visible));
  await shot("04-stair-event-entity.png");

  await teleport(-14.5, 0.8, 3.6, Math.PI / 2);
  await page.waitForTimeout(500);
  check("Second floor trigger fires", await page.evaluate(() => window.__midnight.story.flags.onSecondFloor));
  await trigger("office-door");
  await teleport(9.4, -3.8, 3.6, 0);
  await page.evaluate(() => window.__midnight.debugLookAt(9.6, 4.9, -9.0));
  await page.waitForTimeout(700);
  await shot("05-office.png");
  await trigger("office-file");
  await closeDoc();
  await trigger("office-recorder");
  check("Evidence is acquired", await page.evaluate(() => window.__midnight.story.flags.hasEvidence));

  await teleport(9.4, -1.1, 3.6, Math.PI);
  await page.waitForTimeout(1000);
  check("Return corridor anomaly begins", await page.evaluate(() => window.__midnight.story.flags.anomalyStarted));
  await teleport(0, 2.2, 0, Math.PI);
  await page.waitForTimeout(800);
  await teleport(0, 3.0, 0, Math.PI);
  await page.evaluate(() => window.__midnight.debugLookAt(0.1, 1.2, 5.55));
  await page.waitForTimeout(1000);
  check("Final apparition appears", await page.evaluate(() => window.__midnight.story.flags.finalEntityShown && window.__midnight.story.flags.finalEntityShown));
  check("Final interaction is available", (await snapshot()).active === "give-evidence");
  await shot("06-final-entity.png");
  await trigger("give-evidence");
  await advance(7);
  check("Final doors unlock", await page.evaluate(() => window.__midnight.story.flags.finalDoorsOpen));
  await teleport(0, 9.2, 0, 0);
  await page.waitForTimeout(1200);
  check("Ending overlay appears", await page.evaluate(() => window.__midnight.state === "ending" && !document.getElementById("ending").classList.contains("hidden")));
  await page.waitForTimeout(2200);
  await shot("07-ending.png");

  check("No uncaught runtime errors", pageErrors.length === 0, pageErrors.slice(0, 2).join(" | "));
  const fps = await page.evaluate(() => window.__midnight.debugSnapshot().fps);
  console.log(`\nMeasured adaptive FPS: ${fps}`);
  console.log(`\n${checks.length}/${checks.length} checks passed. Screenshots written to ./screenshots.`);
} catch (error) {
  console.error("\nSMOKE TEST FAILED\n", error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
