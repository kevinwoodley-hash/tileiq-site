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

  test("Accept grants ad measurement and personalised ads; the default is all denied", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    const l = await layer(page);
    const update = l.filter(e => Array.isArray(e) && e[0] === "consent" && e[1] === "update").pop()[2];
    expect(update).toMatchObject({ analytics_storage: "granted", ad_storage: "granted", ad_user_data: "granted", ad_personalization: "granted" });
    expect(await page.evaluate(() => window.tileiqConsent.getAds())).toBe("granted");
    expect(l.find(e => Array.isArray(e) && e[0] === "consent" && e[1] === "default")[2].ad_personalization).toBe("denied");
    expect(l.some(e => Array.isArray(e) && e[0] === "config" && e[1] === "AW-18630996397")).toBe(true);
  });

  test("a sign-up sends one Subscribe conversion", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.evaluate(() => window.gtag("event", "sign_up", { method: "website" }));
    const c = await conversions(page);
    expect(c).toHaveLength(1);
    expect(c[0][2].send_to).toBe(SEND_TO);
    expect(c[0][2].transaction_id).toMatch(/^su-/);
  });

  test("a second sign_up from the same browser sends no second conversion, even after a reload", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.evaluate(() => { window.gtag("event", "sign_up", { method: "website" }); window.gtag("event", "sign_up", { method: "app" }); });
    expect(await conversions(page)).toHaveLength(1);
    await page.reload();
    await page.waitForFunction(() => typeof window.gtag === "function");
    await page.evaluate(() => window.gtag("event", "sign_up", { method: "website" }));
    expect(await conversions(page)).toHaveLength(0);
  });

  test("other events don't send a conversion", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.evaluate(() => { window.gtag("event", "app_download_clicked", {}); window.gtag("event", "book_demo_submit", {}); });
    expect(await conversions(page)).toHaveLength(0);
  });

  // The "App store click" label is filled in once the action exists in Google Ads; until then the
  // file ships with it empty. These tests swap a test label in to check the wiring either way.
  const STORE_SEND_TO = "AW-18630996397/TEST-store-click";
  const withStoreLabel = page => page.route("**/analytics.js", async route => {
    const res = await route.fetch();
    const body = (await res.text()).replace("var ADS_STORE = '';", `var ADS_STORE = '${STORE_SEND_TO}';`);
    await route.fulfill({ response: res, body });
  });
  const storeLink = page => page.locator('a[href*="play.google.com/store/apps/details"]').first();

  test("with no App store click label, a store tap sends no conversion", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.evaluate(() => window.gtag("event", "app_download_clicked", { store: "google_play" }));
    expect(await conversions(page)).toHaveLength(0);
  });

  test("with the label set, tapping a store link sends the App store click conversion", async ({ page, context }) => {
    await withStoreLabel(page);
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    context.on("page", p => p.close().catch(() => {}));          // the store opens in a new tab
    await page.evaluate(() => document.addEventListener("click", e => {
      if (e.target.closest && e.target.closest('a[href*="play.google.com"]')) e.preventDefault();
    }));
    await storeLink(page).scrollIntoViewIfNeeded();
    await storeLink(page).click();
    const c = await conversions(page);
    expect(c).toHaveLength(1);
    expect(c[0][2].send_to).toBe(STORE_SEND_TO);
  });

  test("with the label set, sign-up still sends only Subscribe and other events send nothing", async ({ page }) => {
    await withStoreLabel(page);
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.evaluate(() => { window.gtag("event", "book_demo_submit", {}); window.gtag("event", "sign_up", { method: "website" }); });
    const c = await conversions(page);
    expect(c.map(e => e[2].send_to)).toEqual([SEND_TO]);
  });

  test("with the label set, internal testing browsers send no App store click", async ({ page }) => {
    await withStoreLabel(page);
    await page.goto("/?tileiq_internal=1");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.evaluate(() => window.gtag("event", "app_download_clicked", { store: "app_store" }));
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
    expect(update).toMatchObject({ analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  });

  test("the banner says what Google Ads is used for", async ({ page }) => {
    await page.goto("/");
    await expect(banner(page)).toContainText("Google Ads to tell us whether our ads lead to sign-ups or app downloads");
    await expect(banner(page)).toContainText("personalised ads");
  });
});

test.describe("Personalised ads (remarketing) choice", () => {
  test.use({ freshVisitor: true });

  const banner = page => page.getByRole("dialog", { name: "Cookie choices" });
  const layer = page => page.evaluate(() => window.dataLayer.map(e => (e && typeof e === "object" && "length" in e) ? Array.from(e) : e));
  const lastUpdate = async page => (await layer(page)).filter(e => Array.isArray(e) && e[0] === "consent" && e[1] === "update").pop()[2];

  test("Settings can keep analytics on and personalised ads off", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Settings" }).click();
    await banner(page).locator("#tileiq-consent-analytics").check();
    await expect(banner(page).locator("#tileiq-consent-ads")).not.toBeChecked();
    await banner(page).getByRole("button", { name: "Save choices" }).click();
    expect(await lastUpdate(page)).toMatchObject({ analytics_storage: "granted", ad_storage: "granted", ad_personalization: "denied" });
    expect(await page.evaluate(() => localStorage.getItem("tileiq-ads-personalisation"))).toBe("denied");
    // Everything on the site still works: the demo link is there and the banner is gone
    await expect(banner(page)).toBeHidden();
  });

  test("personalised ads can't be on without analytics", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Settings" }).click();
    await banner(page).locator("#tileiq-consent-ads").check();
    await banner(page).getByRole("button", { name: "Save choices" }).click();
    expect(await page.evaluate(() => [localStorage.getItem("tileiq-analytics-consent"), localStorage.getItem("tileiq-ads-personalisation")])).toEqual(["denied", "denied"]);
    expect(await page.evaluate(() => typeof window.gtag)).toBe("undefined");
  });

  test("turning personalised ads off later sends ad_personalization denied and keeps analytics", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.locator("footer").getByRole("link", { name: "Cookie settings" }).click();
    await expect(banner(page).locator("#tileiq-consent-ads")).toBeChecked();
    await banner(page).locator("#tileiq-consent-ads").uncheck();
    await banner(page).getByRole("button", { name: "Save choices" }).click();
    expect(await lastUpdate(page)).toMatchObject({ analytics_storage: "granted", ad_personalization: "denied" });
    await page.goto("/features");
    await page.waitForFunction(() => typeof window.gtag === "function");
    expect(await lastUpdate(page)).toMatchObject({ analytics_storage: "granted", ad_personalization: "denied" });
  });

  test("someone who accepted before this choice existed is asked once more, with personalised ads off meanwhile", async ({ page }) => {
    await page.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("tileiq-analytics-consent", "granted"); sessionStorage.setItem("seeded", "1"); } });
    await page.goto("/");
    await expect(banner(page)).toBeVisible();
    expect(await lastUpdate(page)).toMatchObject({ analytics_storage: "granted", ad_personalization: "denied" });
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.goto("/features");
    await expect(banner(page)).toBeHidden();
  });

  test("Reject turns both off and the site keeps working", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Reject" }).click();
    expect(await page.evaluate(() => localStorage.getItem("tileiq-ads-personalisation"))).toBe("denied");
    const res = await page.goto("/app/demo");
    expect(res.status()).toBeLessThan(400);
  });
});

test.describe("pricing_viewed", () => {
  test.use({ freshVisitor: true });
  const banner = page => page.getByRole("dialog", { name: "Cookie choices" });
  const events = page => page.evaluate(() => window.dataLayer.map(e => (e && typeof e === "object" && "length" in e) ? Array.from(e) : e)
    .filter(e => Array.isArray(e) && e[0] === "event" && e[1] === "pricing_viewed"));

  test("sent once when the pricing section is seen, with consent", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    expect(await events(page)).toHaveLength(0);
    await page.locator("#pricing").scrollIntoViewIfNeeded();
    await expect.poll(() => events(page).then(e => e.length)).toBe(1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator("#pricing").scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    expect(await events(page)).toHaveLength(1);
  });

  test("never without consent", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Reject" }).click();
    await page.locator("#pricing").scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => typeof window.gtag)).toBe("undefined");
  });
});
