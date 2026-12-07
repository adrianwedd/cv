// @ts-check
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

/**
 * Playwright smoke tests for the CV site.
 *
 * These serve index.html via a local static server and verify
 * core rendering, security, and theme behaviour.
 */

test.describe('CV Site Smoke Tests', () => {

  test('page loads without console errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Filter out expected network warnings (activity-summary, ai-enhancements may 404)
    const realErrors = errors.filter(
      (e) => !e.includes('HTTP 404') && !e.includes('Failed to fetch')
    );
    expect(realErrors).toEqual([]);
  });

  test('title contains "Adrian Wedd"', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Adrian Wedd/);
  });

  test('JSON data loads successfully', async ({ page }) => {
    const fetchErrors = [];
    page.on('response', (response) => {
      if (response.url().includes('base-cv.json') && !response.ok()) {
        fetchErrors.push(`base-cv.json returned ${response.status()}`);
      }
    });

    await page.goto('/');
    await page.waitForLoadState('networkidle');

    expect(fetchErrors).toEqual([]);
  });

  test('no innerHTML usage in script.js', async () => {
    const scriptPath = path.resolve(__dirname, '..', 'assets', 'script.js');
    const content = fs.readFileSync(scriptPath, 'utf8');
    expect(content).not.toMatch(/\.innerHTML\s*=/);
  });

  test('all external links have rel containing "noopener"', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const unsafeLinks = await page.evaluate(() => {
      const links = document.querySelectorAll('a[target="_blank"]');
      const unsafe = [];
      links.forEach((link) => {
        const rel = link.getAttribute('rel') || '';
        if (!rel.includes('noopener')) {
          unsafe.push({ href: link.getAttribute('href'), rel });
        }
      });
      return unsafe;
    });

    expect(unsafeLinks).toEqual([]);
  });

  test('campaign attribution and traffic classification survive CV next steps', async ({ page }) => {
    await page.route(/googletagmanager\.com|google-analytics\.com/, (route) => route.abort());
    await page.goto('/?utm_source=release&utm_medium=internal&utm_campaign=analytics_ship&aw_traffic=internal');

    const nextStep = page.getByRole('link', { name: 'See services' });
    const href = await nextStep.getAttribute('href');
    const url = new URL(href);

    expect(url.origin + url.pathname).toBe('https://adrianwedd.com/services/');
    expect(url.searchParams.get('utm_source')).toBe('release');
    expect(url.searchParams.get('utm_medium')).toBe('internal');
    expect(url.searchParams.get('utm_campaign')).toBe('analytics_ship');
    expect(url.searchParams.get('aw_traffic')).toBe('internal');
  });

  test('dark theme is default', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    // Dark is default when no data-theme attribute is set
    const dataTheme = await page.evaluate(() =>
      document.documentElement.getAttribute('data-theme')
    );
    expect(dataTheme).toBeNull();

    // Verify background is dark (rgb values should be low)
    const bgColor = await page.evaluate(() =>
      getComputedStyle(document.body).backgroundColor
    );
    // Parse rgb(r, g, b) and check brightness is low
    const match = bgColor.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
    if (match) {
      const brightness = (parseInt(match[1]) + parseInt(match[2]) + parseInt(match[3])) / 3;
      expect(brightness).toBeLessThan(50);
    }
  });

  test('curvature field canvas exists', async ({ page }) => {
    await page.goto('/');
    const canvas = page.locator('#curvature-bg');
    await expect(canvas).toBeAttached();
    await expect(canvas).toHaveAttribute('aria-hidden', 'true');
  });

  test('experience section renders entries', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Wait for JS to populate the timeline
    const timelineItems = page.locator('#experience-timeline .timeline-item');
    await expect(timelineItems.first()).toBeVisible({ timeout: 5000 });

    const count = await timelineItems.count();
    expect(count).toBeGreaterThan(0);
  });

  test('projects section renders entries', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const projectCards = page.locator('#projects-grid .project-card');
    await expect(projectCards.first()).toBeVisible({ timeout: 5000 });

    const count = await projectCards.count();
    expect(count).toBeGreaterThan(0);
  });

  test('skills section renders entries', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const skillCategories = page.locator('#skills-container .skill-category');
    await expect(skillCategories.first()).toBeVisible({ timeout: 5000 });

    const count = await skillCategories.count();
    expect(count).toBeGreaterThan(0);
  });

  test('mobile layout has no horizontal overflow and keeps the professional identity visible', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const layout = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(layout.content).toBeLessThanOrEqual(layout.viewport);
    await expect(page.locator('#header .title')).toHaveText('AI Researcher · Systems Architect · Creative Technologist');
  });

  // ── Consent ───────────────────────────────────────────────────────────────
  // The CV shares one consent cookie with adrianwedd.com. Nothing third-party
  // may load until analytics is granted.

  // Match by parsed hostname, not substring: a URL that merely mentions the
  // vendor somewhere in its path or query is not that vendor.
  const THIRD_PARTY_HOSTS = ['googletagmanager.com', 'google-analytics.com', 'licdn.com'];
  const GRANTED_COOKIE = `v1.a1.d0.p0.t${Math.floor(Date.now() / 1000)}`;

  /** @param {string} rawUrl */
  function hostOf(rawUrl) {
    try {
      return new URL(rawUrl).hostname.toLowerCase();
    } catch {
      return '';
    }
  }

  /**
   * @param {string} hostname
   * @param {string} vendor
   */
  function isVendorHost(hostname, vendor) {
    return hostname === vendor || hostname.endsWith(`.${vendor}`);
  }

  /** @param {string | URL} url */
  function isThirdPartyUrl(url) {
    const hostname = hostOf(String(url));
    return THIRD_PARTY_HOSTS.some((vendor) => isVendorHost(hostname, vendor));
  }

  /** @param {string} rawUrl */
  function isGaUrl(rawUrl) {
    return isVendorHost(hostOf(rawUrl), 'googletagmanager.com');
  }

  /** @param {string} rawUrl */
  function isLinkedInUrl(rawUrl) {
    return isVendorHost(hostOf(rawUrl), 'licdn.com');
  }

  /** @param {import('@playwright/test').Page} page */
  function recordThirdParty(page) {
    /** @type {string[]} */
    const requests = [];
    page.on('request', (request) => {
      if (isThirdPartyUrl(request.url())) requests.push(request.url());
    });
    return requests;
  }

  /** @param {import('@playwright/test').Page} page */
  function blockThirdParty(page) {
    return page.route(isThirdPartyUrl, (route) => route.abort());
  }

  test('loads no third-party analytics or advertising before consent', async ({ page }) => {
    const requests = recordThirdParty(page);
    await blockThirdParty(page);

    await page.goto('/');
    await page.waitForLoadState('networkidle');

    expect(requests).toEqual([]);

    // No advertising tag may be present in the document at all, even inert.
    const scriptHosts = await page.evaluate(() =>
      Array.from(document.scripts).map((script) => {
        try {
          return new URL(script.src).hostname.toLowerCase();
        } catch {
          return '';
        }
      })
    );
    expect(scriptHosts.some((hostname) => isVendorHost(hostname, 'licdn.com'))).toBe(false);
    expect(scriptHosts.some((hostname) => isVendorHost(hostname, 'googletagmanager.com'))).toBe(false);

    await expect(page.locator('.consent-banner')).toBeVisible();
  });

  test('allowing analytics writes the shared cookie and only then loads GA4', async ({ page }) => {
    const requests = recordThirdParty(page);
    await blockThirdParty(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Allow analytics' }).click();
    await expect(page.locator('.consent-banner')).toBeHidden();

    await expect
      .poll(() => requests.filter(isGaUrl), { timeout: 5000 })
      .not.toHaveLength(0);
    expect(requests.some(isLinkedInUrl)).toBe(false);

    const cookies = await page.context().cookies();
    const consent = cookies.find((cookie) => cookie.name === 'adrianwedd_consent');
    expect(consent).toBeTruthy();
    if (!consent) throw new Error('shared consent cookie was not written');
    expect(consent.value).toMatch(/^v1\.a1\.d0\.p0\.t\d+$/);
  });

  test('declining records the decision, sends nothing, and does not reprompt', async ({ page }) => {
    const requests = recordThirdParty(page);
    await blockThirdParty(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Decline' }).click();
    await expect(page.locator('.consent-banner')).toBeHidden();
    await page.waitForTimeout(500);

    expect(requests).toEqual([]);
    const cookies = await page.context().cookies();
    const consent = cookies.find((cookie) => cookie.name === 'adrianwedd_consent');
    expect(consent).toBeTruthy();
    if (!consent) throw new Error('a denial should still be recorded');
    expect(consent.value).toMatch(/^v1\.a0\.d0\.p0\.t\d+$/);
    const granted = await page.evaluate(() =>
      /** @type {any} */ (window).__cvConsent.isGranted()
    );
    expect(granted).toBe(false);
  });

  test('honours an existing shared consent decision without prompting', async ({ page, context }) => {
    await context.addCookies([
      { name: 'adrianwedd_consent', value: GRANTED_COOKIE, domain: 'localhost', path: '/' },
    ]);
    const requests = recordThirdParty(page);
    await blockThirdParty(page);

    await page.goto('/');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('.consent-banner')).toHaveCount(0);
    expect(requests.some(isGaUrl)).toBe(true);
  });

  test('the newest consent copy wins and undated legacy values lose', async ({ page }) => {
    await blockThirdParty(page);
    await page.goto('/');

    const rules = await page.evaluate(() => {
      const consent = /** @type {any} */ (window).__cvConsent;
      const now = Math.floor(Date.now() / 1000);
      const older = consent.decode(`v1.a0.d0.p0.t${now - 3600}`);
      const newer = consent.decode(`v1.a1.d0.p0.t${now - 60}`);
      const legacy = consent.decode('adp');
      const expired = consent.decode(`v1.a1.d0.p0.t${now - 200 * 24 * 3600}`);
      return {
        newestOfReversed: consent.newest([older, newer]).analytics,
        newestOfForward: consent.newest([newer, older]).analytics,
        legacyTimestamp: legacy.timestamp,
        legacyVersusDated: consent.newest([legacy, older]).analytics,
        malformed: consent.decode('v1.a1.d0'),
        expired,
      };
    });

    expect(rules.newestOfReversed).toBe(true);
    expect(rules.newestOfForward).toBe(true);
    expect(rules.legacyTimestamp).toBe(0);
    // An undated legacy decision must not outrank a dated one.
    expect(rules.legacyVersusDated).toBe(false);
    expect(rules.malformed).toBeNull();
    // Past the 180-day window a decision is gone, not stale-but-valid.
    expect(rules.expired).toBeNull();
  });

  test('footer cookie settings reopen the choice and allow withdrawal', async ({ page, context }) => {
    await context.addCookies([
      { name: 'adrianwedd_consent', value: GRANTED_COOKIE, domain: 'localhost', path: '/' },
    ]);
    await blockThirdParty(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Cookie settings' }).click();
    await expect(page.locator('.consent-banner')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Withdraw and reload' })).toBeVisible();

    await page.getByRole('button', { name: 'Decline' }).click();
    const cookies = await page.context().cookies();
    expect(cookies.some((cookie) => cookie.name === 'adrianwedd_consent' && cookie.value.includes('a1'))).toBe(false);
  });
});
