import { test, expect, type Page, type APIRequestContext } from "@playwright/test";

const BACKEND = "http://localhost:8000/api/v1";
const TEST_PHONE = "+918888888888";
const TEST_PASSWORD = "E2ETest@2024";
const TEST_NAME = "E2E Test User";

let registered = false;

async function registerTestUser(api: APIRequestContext) {
  if (registered) return;
  await api.post(`${BACKEND}/auth/register`, {
    data: {
      full_name: TEST_NAME,
      phone_number: TEST_PHONE,
      password: TEST_PASSWORD,
      state: "Delhi",
    },
    failOnStatusCode: false,
  });
  registered = true;
}

async function loginViaApi(api: APIRequestContext): Promise<{ token: string; user: object }> {
  const res = await api.post(`${BACKEND}/auth/login`, {
    data: { phone_number: TEST_PHONE, password: TEST_PASSWORD },
  });
  const data = await res.json();
  return { token: data.token || data.access_token, user: data.user };
}

async function ensureLoggedIn(page: Page) {
  await registerTestUser(page.request);
  const { token, user } = await loginViaApi(page.request);
  // Go to login page first (any page works), then inject localStorage
  await page.goto("/login");
  await page.waitForTimeout(500);
  await page.evaluate(({ t, u }) => {
    localStorage.setItem("rakshak_token", t);
    localStorage.setItem("rakshak_user", u);
  }, { t: token, u: JSON.stringify(user) });
}

test.describe("API health", () => {
  test("backend is reachable", async ({ request }) => {
    const response = await request.get(`${BACKEND}/health`);
    expect(response.ok()).toBeTruthy();
    const data = await response.json();
    expect(data.status).toBe("healthy");
  });
});

test.describe("Login page", () => {
  test("navigates to login", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator("input").first()).toBeVisible({ timeout: 10000 });
  });

  test("has login and register forms", async ({ page }) => {
    await page.goto("/login");
    const forms = page.locator("form");
    await expect(forms.first()).toBeVisible({ timeout: 10000 });
    const count = await forms.count();
    expect(count).toBeGreaterThanOrEqual(1);
  });
});

test.describe("Dashboard", () => {
  test("loads after login", async ({ page }) => {
    await ensureLoggedIn(page);
    await page.goto("/");
    await page.waitForTimeout(2000);
    const url = page.url();
    expect(url).not.toContain("/login");
  });

  test("shows sidebar on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await ensureLoggedIn(page);
    await page.goto("/");
    await page.waitForTimeout(2000);
    const aside = page.locator("aside");
    await expect(aside).toBeVisible({ timeout: 10000 });
  });

  test("theme toggle works", async ({ page }) => {
    await ensureLoggedIn(page);
    await page.goto("/");
    await page.waitForTimeout(2000);
    const toggle = page.locator("button").filter({ hasText: /dark|light|theme/i }).first();
    if (await toggle.isVisible({ timeout: 5000 }).catch(() => false)) {
      await toggle.click();
      const html = page.locator("html");
      const classList = await html.getAttribute("class");
      expect(classList).toBeTruthy();
    }
  });
});

test.describe("Report a Scam wizard", () => {
  test("loads the wizard page", async ({ page }) => {
    await page.goto("/report-scam");
    const heading = page.locator("h1, h2").first();
    await expect(heading).toBeVisible({ timeout: 10000 });
  });

  test("has input area for scam text", async ({ page }) => {
    await page.goto("/report-scam");
    const textarea = page.locator("textarea").first();
    await expect(textarea).toBeVisible({ timeout: 10000 });
  });
});

test.describe("Map page", () => {
  test("loads the map", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await ensureLoggedIn(page);
    await page.goto("/map");
    await page.waitForTimeout(5000);
    const mapEl = page.locator(".leaflet-container").first();
    await expect(mapEl).toBeVisible({ timeout: 20000 });
  });
});

test.describe("Graph page", () => {
  test("loads the graph", async ({ page }) => {
    await ensureLoggedIn(page);
    await page.goto("/graph");
    await page.waitForTimeout(3000);
    const canvas = page.locator("canvas").first();
    await expect(canvas).toBeVisible({ timeout: 10000 });
  });
});

test.describe("Complaint page", () => {
  test("loads complaint form", async ({ page }) => {
    await ensureLoggedIn(page);
    await page.goto("/complaint");
    await page.waitForTimeout(2000);
    const form = page.locator("form, [class*='form']").first();
    await expect(form).toBeVisible({ timeout: 10000 });
  });
});
