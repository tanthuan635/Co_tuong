// Kiểm tra bản build trên WebKit (engine của Safari) bằng Playwright.
// Chạy local:        npm run test:webkit           (tự build + chạy vite preview có header COOP/COEP)
// Chạy trên bản thật: BASE_URL=https://... npm run test:webkit   (bỏ qua build/preview)
//   PowerShell:       $env:BASE_URL="https://..."; npm run test:webkit
import { defineConfig, devices } from '@playwright/test'

const PORT = 4180
const remoteUrl = process.env.BASE_URL?.trim()

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: remoteUrl || `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  webServer: remoteUrl
    ? undefined
    : {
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
