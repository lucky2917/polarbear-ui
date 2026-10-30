/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    server: {
      proxy: { '/v0': env.VITE_ENGINE_URL ?? 'http://127.0.0.1:7400' },
    },
    test: {
      include: ['src/**/*.test.ts', 'mock/**/*.test.ts'],
    },
  }
})
