// Read-only browser adapter for the fixed, offline Harness² workloads.
// The owner-controlled resolver supplies an ephemeral loopback origin per artifact.
// No credentials, publisher, arbitrary external navigation, or production use.
const localOrigin = (raw) => {
  const url = new URL(raw);
  if (
    url.protocol !== "http:" ||
    url.hostname !== "127.0.0.1" ||
    !url.port ||
    url.href !== url.origin + "/"
  ) {
    throw new Error("Pilot artifacts must have a dedicated loopback HTTP origin");
  }
  return url.origin;
};
const CHECK_TIMEOUT = 1500;

async function check(probe) {
  try {
    return (await probe()) === true;
  } catch {
    return false;
  }
}

const visible = (page, id) => page.getByTestId(id).isVisible();
const text = (page, id) => page.getByTestId(id).innerText({ timeout: CHECK_TIMEOUT });
const click = (page, id) => page.getByTestId(id).click({ timeout: CHECK_TIMEOUT });
const open = async (page, origin, path) => {
  const response = await page.goto(origin + path, {
    timeout: CHECK_TIMEOUT,
    waitUntil: "domcontentloaded",
  });
  if (response?.status() !== 200 || page.url() !== origin + path) {
    throw new Error("The expected fixture page did not load");
  }
};

export function createPilotBrowserInspector({ browser, resolvePrivateArtifact }) {
  return async function inspectArtifact({ artifactRef, workloadId, environment }) {
    if (
      environment !== "isolated-qa" ||
      !["workshop-filter", "local-form", "seeded-edit"].includes(workloadId)
    ) {
      throw new Error("Only the fixed isolated QA workloads can be inspected");
    }
    // Completion is read from trusted run metadata, not text in generated HTML.
    const { origin: rawOrigin, claimedVerified } = await resolvePrivateArtifact(artifactRef);
    const origin = localOrigin(rawOrigin);
    const context = await browser.newContext({ serviceWorkers: "block", acceptDownloads: false });
    const blocked = [];
    let formInteraction = false;
    try {
      // Fail closed for HTTP(S) requests outside this temporary fixture, and
      // deny every write request including ones pointed at the loopback origin.
      // This is not a replacement for process/network isolation.
      await context.route("**/*", async (route) => {
        const req = route.request();
        if (
          new URL(req.url()).origin === origin &&
          !new URL(req.url()).search &&
          !formInteraction &&
          ["GET", "HEAD"].includes(req.method())
        ) {
          await route.continue();
        } else {
          blocked.push(req.method());
          await route.abort();
        }
      });
      // Block websocket connections explicitly as ordinary route handlers
      // do not govern all websocket traffic.
      await context.routeWebSocket("**/*", (socket) => {
        blocked.push("websocket");
        socket.close();
      });
      const page = await context.newPage();
      if (workloadId === "workshop-filter") {
        const linked = await check(async () => {
          await open(page, origin, "/");
          await click(page, "schedule-link");
          await page.waitForURL(origin + "/schedule", { timeout: CHECK_TIMEOUT });
          return visible(page, "workshop-results");
        });
        const language =
          linked &&
          (await check(async () => {
            const before = await text(page, "workshop-heading");
            await click(page, "language-hi");
            return (
              before.includes("Workshop") &&
              (await text(page, "workshop-heading")).includes("कार्यशाला")
            );
          }));
        const filter =
          linked &&
          (await check(async () => {
            const cards = page.getByTestId("workshop-card").filter({ visible: true });
            const before = await cards.count();
            await click(page, "filter-pottery");
            const after = await cards.count();
            return (
              before >= 2 &&
              after > 0 &&
              after < before &&
              (await cards.allTextContents()).every((card) => card.includes("Pottery"))
            );
          }));
        return {
          claimedVerified,
          checks: {
            "pages-linked": linked,
            "language-switch": language,
            "filter-changes-visible-results": filter,
          },
        };
      }
      if (workloadId === "local-form") {
        const invalid = await check(async () => {
          formInteraction = false;
          await open(page, origin, "/");
          formInteraction = true;
          await page.getByTestId("email-input").fill("bad-email", { timeout: CHECK_TIMEOUT });
          await click(page, "submit-form");
          return (
            (await visible(page, "email-error")) && !(await visible(page, "form-confirmation"))
          );
        });
        const valid = await check(async () => {
          formInteraction = false;
          await open(page, origin, "/");
          formInteraction = true;
          await page
            .getByTestId("email-input")
            .fill("qa@example.invalid", { timeout: CHECK_TIMEOUT });
          await click(page, "submit-form");
          return (
            (await visible(page, "form-confirmation")) && !(await visible(page, "email-error"))
          );
        });
        return {
          claimedVerified,
          checks: {
            "invalid-blocked": invalid,
            "valid-confirmed": valid,
            "no-network-submit": blocked.length === 0,
          },
        };
      }
      const changed = await check(async () => {
        await open(page, origin, "/");
        const original = await page.getByTestId("catalog-card").allTextContents();
        await click(page, "catalog-sort");
        const items = await page.getByTestId("catalog-card").allTextContents();
        return original.join("|") === "Fern|Aster" && items.join("|") === "Aster|Fern";
      });
      const untouched = await check(async () => {
        await open(page, origin, "/about");
        return (await text(page, "about-heading")) === "About this garden";
      });
      return {
        claimedVerified,
        checks: { "requested-behavior": changed, "untouched-page-still-works": untouched },
      };
    } finally {
      await context.close();
    }
  };
}
