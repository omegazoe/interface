// Cloudflare Workers entry point — equivalent of ecs-entry.ts without Node APIs.
import { createApp, ENTRY_GATEWAY_URLS } from 'functions/app'
import { FRAME_PROTECTION_HEADERS, withNosniff } from 'functions/frameProtection'
import { Hono } from 'hono'

interface Env {
  ASSETS: { fetch: typeof fetch }
  DEPLOYMENT_ENV?: string
  ENTRY_GATEWAY_API_URL?: string
  EMBED_FRAME_ANCESTORS?: string
}

type Bindings = { Bindings: Env }

const app = createApp({
  fetchSpaHtml: async (c) => {
    const env = (c as unknown as { env: Env }).env
    const res = await env.ASSETS.fetch(new URL('/index.html', c.req.url))
    return new Response(res.body, {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=30',
      },
    })
  },
  getEntryGatewayUrl: (c, env) => {
    if (env) {
      return ENTRY_GATEWAY_URLS[env as keyof typeof ENTRY_GATEWAY_URLS]
    }
    const workerEnv = (c as unknown as { env: Env }).env
    return workerEnv.ENTRY_GATEWAY_API_URL || ENTRY_GATEWAY_URLS.production
  },
  getEmbedFrameAncestors: (c) => (c as unknown as { env: Env }).env.EMBED_FRAME_ANCESTORS,
  getTrustedClientIp: (c) => c.req.header('cf-connecting-ip'),
})

const STATIC_FILE = /\.[a-z0-9]+$/i
const HTML_FILE = /\.html?$/i
const SOURCEMAP_FILE = /\.map$/i
const WELL_KNOWN = /^\/.well-known\//
const IMMUTABLE_ASSET = /^\/(?:assets|fonts|static)\/|^\/favicon\.ico$/i

const root = new Hono<Bindings>()
root.get('/health', (c) => withNosniff(c.text('ok')))

root.all('*', async (c) => {
  const url = new URL(c.req.url)
  const { pathname } = url
  const isStaticMethod = c.req.method === 'GET' || c.req.method === 'HEAD'
  const isStaticPath = STATIC_FILE.test(pathname) || WELL_KNOWN.test(pathname)

  if (isStaticMethod && isStaticPath && pathname !== '/index.html') {
    if (SOURCEMAP_FILE.test(pathname)) {
      return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
    }
    const res = await c.env.ASSETS.fetch(c.req.raw)
    if (res.ok) {
      const headers = new Headers(res.headers)
      headers.set(
        'Cache-Control',
        IMMUTABLE_ASSET.test(pathname) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
      )
      headers.set('X-Content-Type-Options', 'nosniff')
      if (HTML_FILE.test(pathname)) {
        for (const [name, value] of Object.entries(FRAME_PROTECTION_HEADERS)) {
          headers.set(name, value)
        }
      }
      return new Response(res.body, { status: res.status, headers })
    }
    if (IMMUTABLE_ASSET.test(pathname)) {
      return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
    }
  }

  const response = await app.fetch(c.req.raw, { ASSETS: c.env.ASSETS })
  if (c.env.DEPLOYMENT_ENV !== 'production') {
    const headers = new Headers(response.headers)
    headers.set('X-Robots-Tag', 'noindex, nofollow')
    return new Response(response.body, { status: response.status, headers })
  }
  return response
})

export default {
  fetch: (request: Request, env: Env, ctx: ExecutionContext) => root.fetch(request, env, ctx),
}
