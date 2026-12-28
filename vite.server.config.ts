import { defineConfig } from 'vite'

/** Builds the server and its commands into dist-server. */
export default defineConfig({
  publicDir: false,
  build: {
    ssr: true,
    outDir: 'dist-server',
    target: 'node22',
    rolldownOptions: { input: { main: 'server/main.ts', cli: 'server/cli.ts' } },
  },
})
