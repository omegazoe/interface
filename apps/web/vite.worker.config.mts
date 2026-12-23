import { defineConfig } from 'vite'
import { enableDebugRoutes } from './scripts/debug-routes'

if (process.env.DEPLOY_TARGET !== 'worker') {
  throw new Error(`vite.worker.config.mts: DEPLOY_TARGET must be worker (got ${process.env.DEPLOY_TARGET})`)
}

export default defineConfig({
  root: __dirname,
  envDir: false,
  define: {
    'process.env.ENABLE_DEBUG_ROUTES': JSON.stringify(enableDebugRoutes(process.env.DEPLOYMENT_ENV)),
    'process.env.CLOUD_FUNCTIONS_DATA_API_ENDPOINT_OVERRIDE': 'undefined',
    'process.env.CLOUD_FUNCTIONS_LIQUIDITY_ENDPOINT_OVERRIDE': 'undefined',
  },
  resolve: {
    tsconfigPaths: true,
    alias: {
      '@vercel/og': new URL('./functions/og-stub.ts', import.meta.url).pathname,
    },
    conditions: ['workerd', 'worker', 'browser'],
  },
  ssr: {
    noExternal: true,
    target: 'webworker',
  },
  build: {
    ssr: 'functions/worker-entry.ts',
    outDir: 'build/worker',
    emptyOutDir: true,
    copyPublicDir: false,
    minify: true,
    sourcemap: false,
    rolldownOptions: {
      output: {
        entryFileNames: 'index.mjs',
        codeSplitting: false,
      },
    },
  },
})
