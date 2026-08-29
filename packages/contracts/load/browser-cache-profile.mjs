import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import { chromium, webkit } from '@playwright/test';

const targetOrigin = (process.env.BASE_URL || '').replace(/\/$/u, '');
const authToken = process.env.LOAD_AUTH_TOKEN;
const runId = process.env.RUN_ID;
const exhibitCode = (process.env.EXHIBIT_CODES || '').split(',').filter(Boolean)[0];
const outputPath = resolve(process.env.BROWSER_CACHE_OUTPUT || 'load/results/browser-cache-summary.json');
const sampleCount = Number(process.env.CACHE_SAMPLES_PER_BROWSER || 30);

function requireConfiguration() {
  let target;
  try {
    target = new URL(targetOrigin);
  } catch {
    throw new Error('BASE_URL must be an authorized HTTPS staging origin');
  }
  if (target.protocol !== 'https:' || target.origin !== targetOrigin) {
    throw new Error('BASE_URL must be an authorized HTTPS staging origin with no path');
  }
  if (!authToken) throw new Error('LOAD_AUTH_TOKEN is required');
  if (!runId || !/^[A-Za-z0-9][A-Za-z0-9_-]{15,127}$/u.test(runId)) {
    throw new Error('RUN_ID must match the authorized k6 release run');
  }
  if (!exhibitCode) throw new Error('EXHIBIT_CODES must contain an approved opaque code');
  if (!Number.isInteger(sampleCount) || sampleCount < 20) {
    throw new Error('CACHE_SAMPLES_PER_BROWSER must be an integer of at least 20');
  }
}

function percentile95(samples) {
  const sorted = [...samples].sort((left, right) => left - right);
  return sorted[Math.ceil(sorted.length * 0.95) - 1];
}

async function profileBrowser(browserId, browserType, viewport) {
  const browser = await browserType.launch({ headless: true });
  try {
    const context = await browser.newContext({
      viewport,
      isMobile: true,
      hasTouch: true,
      locale: 'en-US',
      serviceWorkers: 'allow',
      extraHTTPHeaders: {
        Authorization: `Bearer ${authToken}`,
        'X-Companion-Load-Test': 'wave-6-staging-only',
        'X-Companion-Load-Run': runId,
      },
    });
    const page = await context.newPage();
    const route = `${targetOrigin}/e/${encodeURIComponent(exhibitCode)}`;
    const response = await page.goto(route, { waitUntil: 'networkidle' });
    if (response?.status() !== 200) throw new Error(`${browserId} cache warm failed`);
    await page.locator('main').waitFor();
    await page.locator('[data-companion-cache-ready="true"]').waitFor();
    await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) throw new Error('Service Worker is unavailable');
      await navigator.serviceWorker.ready;
    });

    await context.setOffline(true);
    const samples = [];
    for (let index = 0; index < sampleCount; index += 1) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.locator('main').waitFor();
      await page.locator('[data-companion-cache-ready="true"]').waitFor();
      const measurement = await page.evaluate(() => {
        const navigation = performance.getEntriesByType('navigation')[0];
        return navigation instanceof PerformanceNavigationTiming
          ? navigation.duration
          : performance.now();
      });
      if (!Number.isFinite(measurement) || measurement < 0) {
        throw new Error(`${browserId} produced an invalid cached interaction measurement`);
      }
      if (await page.getByText(/first-time loading cannot be guaranteed/iu).count() > 0) {
        throw new Error(`${browserId} rendered the first-load limitation instead of cached content`);
      }
      samples.push(measurement);
    }
    await context.close();
    return {
      browserId,
      viewport,
      sampleCount: samples.length,
      p95Milliseconds: percentile95(samples),
      samplesMilliseconds: samples,
    };
  } finally {
    await browser.close();
  }
}

requireConfiguration();
const profiles = [];
profiles.push(await profileBrowser('android-chrome', chromium, { width: 412, height: 915 }));
profiles.push(await profileBrowser('ios-safari', webkit, { width: 390, height: 844 }));
const allSamples = profiles.flatMap((profile) => profile.samplesMilliseconds);
const artifact = {
  schemaVersion: '1.0.0',
  runId,
  targetOrigin,
  measuredAt: new Date().toISOString(),
  exhibitCode,
  cacheMode: 'SERVICE_WORKER_OFFLINE_ROUTE_RELOAD',
  profiles,
  aggregate: {
    sampleCount: allSamples.length,
    p95Milliseconds: percentile95(allSamples),
  },
};
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(artifact, null, 2)}\n`, 'utf8');
console.log(`Wrote browser cache evidence to ${outputPath}`);
