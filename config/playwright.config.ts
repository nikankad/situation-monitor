import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: '../tests/e2e',
	outputDir: '../test-results',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	workers: process.env.CI ? 1 : undefined,
	reporter: 'html',
	use: {
		baseURL: 'http://localhost:4173/situation-monitor/',
		trace: 'on-first-retry',
		// Use an installed Chromium instead of the one Playwright downloads
		launchOptions: { executablePath: process.env.CHROMIUM_PATH }
	},
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'] }
		}
	],
	webServer: {
		command: 'npm run preview',
		url: 'http://localhost:4173/situation-monitor/',
		reuseExistingServer: !process.env.CI
	}
});
