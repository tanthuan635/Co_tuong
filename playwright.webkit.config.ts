// Kiểm tra bản build trên WebKit (engine của Safari) bằng Playwright.
// Chạy: npm run test:webkit  (tự build + chạy vite preview có header COOP/COEP)
import { defineConfig, devices } from '@playwright/test'

const PORT = 4180

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'webkit-desktop', use: { ...devices['Desktop Safari'] } },
    { name: 'webkit-iphone-14', use: { ...devices['iPhone 14'] } },
  ],
})
