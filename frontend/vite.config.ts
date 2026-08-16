/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/setupTests.ts'],
    globals: true,
    // e2e/ holds Playwright specs (run via `npm run test:e2e`), not Vitest tests.
    exclude: ['e2e/**', 'node_modules/**'],
  },
})
