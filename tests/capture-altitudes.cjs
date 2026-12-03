const { chromium } = require('C:/Users/macie/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright-core');
const fs = require('fs');
const path = require('path');

async function capture() {
  console.log('=== STARTING ALTITUDE RENDERING VERIFICATION (50m, 300m, 1km, 3km) ===');

  const artifactsDir = path.resolve(__dirname, 'artifacts');
  if (!fs.existsSync(artifactsDir)) {
    fs.mkdirSync(artifactsDir, { recursive: true });
  }

  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: [
      '--enable-webgl',
      '--enable-webgl2-compute-context',
      '--use-gl=angle',
      '--ignore-gpu-blocklist',
      '--window-size=1920,1080',
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });

  const page = await context.newPage();

  const errors = [];
  page.on('console', (msg) => {
    const text = msg.text();
    if (msg.type() === 'error' && !text.includes('favicon.ico') && !text.includes('404')) {
      errors.push(`Console Error: ${text}`);
    }
  });

  page.on('pageerror', (err) => {
    errors.push(`Page Error: ${err.message}`);
  });

  console.log('Connecting to http://localhost:8120 ...');
  await page.goto('http://localhost:8120', { waitUntil: 'domcontentloaded', timeout: 15000 });

  // Initial wait for Three.js engine and first batch of chunks
  console.log('Waiting for engine to warm up and stream initial terrain...');
  await page.waitForTimeout(4000);

  const altitudes = [
    { target: 50, buttonText: '50m', filename: 'render-altitude-50m.png' },
    { target: 300, buttonText: '300m', filename: 'render-altitude-300m.png' },
    { target: 1000, buttonText: '1 km', filename: 'render-altitude-1000m.png' },
    { target: 3000, buttonText: '3 km', filename: 'render-altitude-3000m.png' },
  ];

  const results = [];

  for (const alt of altitudes) {
    console.log(`\n--- Transitioning to ${alt.target}m altitude (${alt.buttonText}) ---`);

    // Click the jump button in the HUD
    const clicked = await page.evaluate((btnLabel) => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const targetBtn = buttons.find((b) => (b.textContent || '').trim() === btnLabel);
      if (targetBtn) {
        targetBtn.click();
        return true;
      }
      return false;
    }, alt.buttonText);

    console.log(`Jump button "${alt.buttonText}" clicked: ${clicked}`);

    // Allow 3.5 seconds for QuadTree LOD to adjust and stream geometry at this altitude
    await page.waitForTimeout(3500);

    // Read HUD state
    const telemetry = await page.evaluate(() => {
      const hud = document.getElementById('hud-overlay');
      const text = hud ? hud.innerText.replace(/\s+/g, ' ').trim() : '';
      return {
        hudText: text,
      };
    });

    console.log(`Telemetry at ${alt.target}m: ${telemetry.hudText.substring(0, 160)}...`);

    const screenshotPath = path.join(artifactsDir, alt.filename);
    await page.screenshot({ path: screenshotPath, type: 'png' });
    const stat = fs.statSync(screenshotPath);
    console.log(`✓ Screenshot captured: ${screenshotPath} (${stat.size} bytes)`);

    results.push({
      altitude: alt.target,
      buttonText: alt.buttonText,
      screenshotPath,
      sizeBytes: stat.size,
      telemetry: telemetry.hudText,
    });
  }

  await browser.close();

  console.log('\n=== VERIFICATION SUMMARY ===');
  console.log(`Errors logged: ${errors.length}`);
  if (errors.length > 0) {
    console.warn(errors);
  }

  for (const r of results) {
    console.log(`Altitude ${r.altitude}m -> ${path.basename(r.screenshotPath)} (${(r.sizeBytes / 1024).toFixed(1)} KB)`);
  }

  if (errors.length > 0) {
    throw new Error(`Encountered ${errors.length} errors during rendering verification`);
  }
}

capture().catch((err) => {
  console.error('Altitude verification failed:', err);
  process.exit(1);
});
