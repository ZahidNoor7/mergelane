import { defineConfig } from '@playwright/test'

// Drives the real Mergelane window (the main checkout's development build) to capture the promo's
// screens. Not a test suite: one serial run, no retries.
export default defineConfig({
  testDir: '.',
  testMatch: /capture\.spec\.ts$/,
  timeout: 15 * 60_000,
  workers: 1,
  retries: 0,
  reporter: 'list'
})
