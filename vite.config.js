import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

function versionTrackerPlugin(version) {
  return {
    name: 'version-tracker-plugin',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version, builtAt: new Date().toISOString() }, null, 2),
      })
    },
    buildStart() {
      try {
        const publicDir = path.resolve(__dirname, 'public')
        if (fs.existsSync(publicDir)) {
          fs.writeFileSync(
            path.join(publicDir, 'version.json'),
            JSON.stringify({ version, builtAt: new Date().toISOString() }, null, 2),
            'utf8'
          )
        }
      } catch {
        // Non-blocking
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxyTarget = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8001'
  const buildVersion = String(Date.now())

  return {
    define: {
      __APP_BUILD_VERSION__: JSON.stringify(buildVersion),
    },
    plugins: [
      react(),
      versionTrackerPlugin(buildVersion),
    ],
    server: {
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
  }
})
