import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig(({ mode }) => {
  // `pnpm dev:demo` / `pnpm build:demo`: runs in the browser on invented
  // sample data (src/demo), no Supabase needed.
  const demo = mode === 'demo'
  return {
    base: demo ? './' : '/',
    plugins: [react(), tailwindcss()],
    // supabase-js alone is most of the main chunk; one ~165 kB gzip bundle is fine for this app.
    build: { chunkSizeWarningLimit: 700 },
    resolve: {
      alias: [
        ...(demo
          ? [
              {
                find: /^@\/lib\/supabase$/,
                replacement: fileURLToPath(new URL('./src/demo/supabase.ts', import.meta.url)),
              },
            ]
          : []),
        { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      ],
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
    },
  }
})
