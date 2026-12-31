import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    // Component tests in __tests__/ need jsdom; pure logic tests use node.
    // Per-file @vitest-environment override is used for component test files.
    environment: 'node',
    environmentMatchGlobs: [
      ['src/components/__tests__/**', 'jsdom'],
    ],
    globals: true,
    include: ['src/**/*.{test,spec}.{js,jsx}'],
    exclude: ['node_modules'],
  },
})
