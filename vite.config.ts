import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { siteName } from './src/config.ts'

// Browsers enforce this rule: the published site may load only its own files.
const contentRules = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

function pageHead(): Plugin {
  let building = false
  return {
    name: 'page-head',
    configResolved(config) {
      building = config.command === 'build'
    },
    transformIndexHtml(html) {
      return {
        html: html.replaceAll('%SITE_NAME%', siteName),
        // The development server needs inline scripts, so the rule applies to the built site only.
        tags: building
          ? [
              {
                tag: 'meta',
                attrs: { 'http-equiv': 'Content-Security-Policy', content: contentRules },
                injectTo: 'head-prepend' as const,
              },
            ]
          : [],
      }
    },
  }
}

export default defineConfig({
  // Relative paths let the built site run from any folder on any static host.
  base: './',
  plugins: [react(), pageHead()],
  build: { assetsInlineLimit: 0 },
  // While developing, the API comes from `npm run dev:server`.
  // The address is passed on unchanged, because the server refuses requests from other sites.
  server: { proxy: { '/api': { target: 'http://localhost:3000', changeOrigin: false } } },
})
