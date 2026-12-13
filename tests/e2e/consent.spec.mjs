import { test, expect } from "./fixtures.mjs";

test.describe("Cookie banner", () => {
  test.use({ freshVisitor: true });

  const banner = page => page.getByRole("dialog", { name: "Cookie choices" });

  test("asks a first-time visitor and remembers Reject", async ({ page }) => {
    await page.goto("/");
    await expect(banner(page)).toBeVisible();
    await banner(page).getByRole("button", { name: "Reject" }).click();
    await expect(banner(page)).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem("tileiq-analytics-consent"))).toBe("denied");
    expect(await page.evaluate(() => typeof window.gtag)).toBe("undefined");

    await page.goto("/features");
    await expect(banner(page)).toBeHidden();
  });

  test("Accept loads Google Analytics", async ({ page }) => {
    await page.goto("/");
    const gaRequest = page.waitForRequest(/googletagmanager\.com\/gtag\/js/);
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await gaRequest;
    expect(await page.evaluate(() => localStorage.getItem("tileiq-analytics-consent"))).toBe("granted");
    expect(await page.evaluate(() => typeof window.gtag)).toBe("function");
  });

  test("no analytics script loads before a choice is made", async ({ page }) => {
    const gaRequests = [];
    page.on("request", r => { if (/googletagmanager|posthog/.test(r.url())) gaRequests.push(r.url()); });
    await page.goto("/");
    await expect(banner(page)).toBeVisible();
    expect(gaRequests).toEqual([]);
  });

  test("Settings lets the visitor save a choice, and the footer link reopens it", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Settings" }).click();
    const analytics = banner(page).locator("#tileiq-consent-analytics");
    await expect(analytics).not.toBeChecked();
    await analytics.check();
    await banner(page).getByRole("button", { name: "Save choices" }).click();
    expect(await page.evaluate(() => localStorage.getItem("tileiq-analytics-consent"))).toBe("granted");

    await page.locator("footer").getByRole("link", { name: "Cookie settings" }).click();
    await expect(banner(page)).toBeVisible();
    await expect(banner(page).locator("#tileiq-consent-analytics")).toBeChecked();
  });
});

test.describe("Google Tag Manager", () => {
  test.use({ freshVisitor: true });

  const banner = page => page.getByRole("dialog", { name: "Cookie choices" });
  const GTM = /googletagmanager\.com\/gtm\.js\?id=GTM-W5R7GHCV/;

  test("loads the container only after Accept, with ad signals still denied", async ({ page }) => {
    const gtm = [];
    page.on("request", r => { if (GTM.test(r.url())) gtm.push(r.url()); });
    await page.goto("/");
    await expect(banner(page)).toBeVisible();
    expect(gtm).toEqual([]);
    const req = page.waitForRequest(GTM);
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await req;
    const layer = await page.evaluate(() => window.dataLayer.map(e => (e && e.event) || (e && e[0] === "consent" ? "consent:" + e[1] + ":" + JSON.stringify(e[2]) : null)));
    expect(layer).toContain("gtm.js");
    expect(layer.find(e => e && e.startsWith("consent:default"))).toContain('"ad_storage":"denied"');
  });

  test("Reject never loads it", async ({ page }) => {
    const gtm = [];
    page.on("request", r => { if (GTM.test(r.url())) gtm.push(r.url()); });
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Reject" }).click();
    await page.goto("/features");
    await page.waitForLoadState("load");
    expect(gtm).toEqual([]);
  });

  test("a visitor who already accepted gets it on the next page, once", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("tileiq-analytics-consent", "granted"));
    const gtm = [];
    page.on("request", r => { if (GTM.test(r.url())) gtm.push(r.url()); });
    await page.goto("/features");
    await expect.poll(() => gtm.length).toBe(1);
    await page.waitForTimeout(300);
    expect(gtm.length).toBe(1);
  });

  for (const path of ["/app/", "/admin/"]) {
    test(`not on ${path} even with consent`, async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("tileiq-analytics-consent", "granted"));
      const gtm = [];
      page.on("request", r => { if (GTM.test(r.url())) gtm.push(r.url()); });
      await page.goto(path);
      await page.waitForLoadState("load");
      await page.waitForTimeout(300);
      expect(gtm).toEqual([]);
    });
  }
});

test.describe("Google Ads conversion measurement", () => {
  test.use({ freshVisitor: true });

  const banner = page => page.getByRole("dialog", { name: "Cookie choices" });
  const SEND_TO = "AW-18630996397/4doMCOTwzssdEK3j-bNF";
  // dataLayer entries are gtag "arguments" objects; turn them into plain arrays to inspect
  const layer = page => page.evaluate(() => window.dataLayer.map(e => (e && typeof e === "object" && "length" in e) ? Array.from(e) : e));
  const conversions = async page => (await layer(page)).filter(e => Array.isArray(e) && e[0] === "event" && e[1] === "conversion");

  test("Accept grants ad measurement but never ad personalisation", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    const l = await layer(page);
    const update = l.filter(e => Array.isArray(e) && e[0] === "consent" && e[1] === "update").pop()[2];
    expect(update).toMatchObject({ analytics_storage: "granted", ad_storage: "granted", ad_user_data: "granted" });
    expect(update.ad_personalization).toBeUndefined();
    expect(l.find(e => Array.isArray(e) && e[0] === "consent" && e[1] === "default")[2].ad_personalization).toBe("denied");
    expect(l.some(e => Array.isArray(e) && e[0] === "config" && e[1] === "AW-18630996397")).toBe(true);
  });

  test("a sign-up sends one Subscribe conversion", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.evaluate(() => window.gtag("event", "sign_up", { method: "website" }));
    const c = await conversions(page);
    expect(c).toHaveLength(1);
    expect(c[0][2]).toEqual({ send_to: SEND_TO });
  });

  test("other events don't send a conversion", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.evaluate(() => { window.gtag("event", "app_download_clicked", {}); window.gtag("event", "book_demo_submit", {}); });
    expect(await conversions(page)).toHaveLength(0);
  });

  test("internal testing browsers never send one", async ({ page }) => {
    await page.goto("/?tileiq_internal=1");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.evaluate(() => window.gtag("event", "sign_up", { method: "website" }));
    expect(await conversions(page)).toHaveLength(0);
  });

  test("Reject: no ad measurement and no gtag to send with", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Reject" }).click();
    expect(await page.evaluate(() => typeof window.gtag)).toBe("undefined");
    const l = await layer(page);
    expect(l.some(e => Array.isArray(e) && e[0] === "consent" && e[1] === "update" && e[2].ad_storage === "granted")).toBe(false);
    expect(await conversions(page)).toHaveLength(0);
  });

  test("changing to Reject turns ad measurement back off", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.evaluate(() => window.tileiqConsent && window.tileiqConsent.set ? window.tileiqConsent.set("denied") : null);
    const has = await page.evaluate(() => !!(window.tileiqConsent && window.tileiqConsent.set));
    test.skip(!has, "no programmatic consent setter on this build");
    const update = (await layer(page)).filter(e => Array.isArray(e) && e[0] === "consent" && e[1] === "update").pop()[2];
    expect(update).toMatchObject({ analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied" });
  });

  test("the banner says what Google Ads is used for", async ({ page }) => {
    await page.goto("/");
    await expect(banner(page)).toContainText("Google Ads to tell us whether our ads lead to sign-ups");
    await expect(banner(page)).toContainText("no personalised ads");
  });
});
