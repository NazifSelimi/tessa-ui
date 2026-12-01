import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { validateBuildApiUrl } from './scripts/validate-build-env'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    validateBuildApiUrl(process.env.VITE_API_URL ?? env.VITE_API_URL, mode)
  }
  return {
  plugins: [react()],
  // npm run mobile:live: the phone app loads from this dev server; /api and
  // /storage go on to staging, so the API sees no new origin to allow.
  server: mode === 'mobile-live' ? {
    host: true,
    port: 5182,
    strictPort: true,
    proxy: Object.fromEntries(['/api', '/storage'].map((path) => [path, {
      target: 'https://staging.tessa.mk',
      changeOrigin: true,
      configure: (proxy: { on: (event: 'proxyReq', cb: (req: { removeHeader: (name: string) => void }) => void) => void }) => {
        // Without these the API treats the call like the website (cookies + CSRF)
        // instead of the app (sign-in token).
        proxy.on('proxyReq', (req) => {
          req.removeHeader('origin');
          req.removeHeader('referer');
        });
      },
    }])),
  } : undefined,
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            { name: 'vendor-redux', test: /[\\/]node_modules[\\/](@reduxjs[\\/]toolkit|react-redux|redux|redux-persist|immer|reselect)[\\/]/ },
            // antd intentionally excluded: lets the bundler tree-shake unused
            // components & icons instead of bundling the entire library
          ],
        },
      },
    },
  },
  }
})
