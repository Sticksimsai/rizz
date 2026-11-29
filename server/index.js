// Rizz server: serves the app, hosts token metadata, keeps a live view of every
// coin on the Rizz LaunchLab platform, and proxies RPC so the key stays private.
import express from 'express'
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { selftest, swapApi } from './selftest.js'
import { UPCOMING } from './upcoming.js'
import fs from 'node:fs'
import { pump, pumpLoop, RULES as PUMP_RULES } from './pump.js'
import { xLink } from '../shared/links.js'
import { initDb, saveMeta, getMeta, saveCoin, listCoins, bumpSwipe, listSwipes } from './db.js'
import {
  RPC_URL, PLATFORM_ID, ADMIN, PROGRAM, getPlatform, getLaunchConfig, discoverPools, tokenMeta, getCpmmConfigs, getSolUsd, readPools,
  apiMintList, apiTrades, apiKline, rpcTrades, topHolders, verifyPool,
} from './chain.js'

const PORT = process.env.PORT || 3000
const BASE = (process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, '')
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '3mb' }))

// ---------- tiny rate limiter
const hits = new Map()
const limit = (key, max, ms) => {
  const now = Date.now(), h = (hits.get(key) || []).filter(t => now - t < ms)
  h.push(now); hits.set(key, h)
  return h.length > max
}
const ip = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim()

// ---------- live state
const state = { coins: new Map(), updated: 0, solUsd: 150, swipes: {} }
const voted = new Map() // ip|mint|dir -> day, so one browser cannot stack a tally
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

async function refreshList() {
  const [apiRows, local] = await Promise.all([apiMintList(), listCoins()])
  for (const r of apiRows) {
    const c = state.coins.get(r.mint) || {}
    state.coins.set(r.mint, {
      ...c, mint: r.mint, poolId: r.poolId, name: r.name, symbol: r.symbol, description: r.description,
      image: r.imgUrl, twitter: r.twitter, telegram: r.telegram, website: r.website, creator: r.creator,
      createdAt: r.createAt, apiMc: r.marketCap, volumeUsd: r.volumeU,
    })
  }
  for (const l of local) {
    if (state.coins.has(l.mint) && state.coins.get(l.mint).name) continue
    const m = l.metaId ? await getMeta(l.metaId) : null
    state.coins.set(l.mint, {
      ...(state.coins.get(l.mint) || {}), mint: l.mint, poolId: l.poolId, name: l.name, symbol: l.symbol, creator: l.creator,
      description: m?.description || '', image: m?.image ? `${BASE}/m/${l.metaId}.img` : '',
      twitter: m?.twitter, telegram: m?.telegram, website: m?.website, createdAt: new Date(l.createdAt).getTime(),
    })
  }
}

// Coins launched under the platform from anywhere (not only this site) are found on-chain.
let lastDiscover = 0
async function refreshDiscover() {
  if (Date.now() - lastDiscover < 45_000) return
  lastDiscover = Date.now()
  const pools = await discoverPools()
  state.discovered = pools.length
  for (const p of pools) {
    const c = state.coins.get(p.mint)
    if (c && c.name) continue
    const m = await tokenMeta(p.mint).catch(() => null)
    state.coins.set(p.mint, {
      ...(c || {}), mint: p.mint, poolId: p.poolId, creator: p.creator, name: m?.name || p.mint.slice(0, 4), symbol: m?.symbol || p.mint.slice(0, 4),
      description: m?.description || '', image: m?.image || '', twitter: m?.twitter, telegram: m?.telegram, website: m?.website,
      createdAt: c?.createdAt || m?.createdAt || Date.now(), onchain: true,
    })
  }
}

async function refreshPools() {
  const list = [...state.coins.values()]
  if (!list.length) return
  state.solUsd = await getSolUsd()
  const pools = await readPools(list.map(c => c.poolId))
  for (const c of list) {
    const p = pools[c.poolId]
    if (!p) continue
    Object.assign(c, {
      priceSol: p.priceSol, supply: p.supply, curve: p.finishing, raisedSol: p.raisedSol, targetSol: p.targetSol,
      graduated: p.status > 0 || p.finishing >= 100, vaultA: p.vaultA, creator: c.creator || p.creator,
      mcUsd: p.priceSol * p.supply * state.solUsd,
    })
  }
  state.updated = Date.now()
}

async function refreshActivity(c) {
  let trades = await apiTrades(c.poolId)
  if (!trades || !trades.length) trades = await rpcTrades(c.poolId, c.mint).catch(() => [])
  trades = [...trades].sort((x, y) => x.t - y.t) // the API returns newest first
  c.trades = trades.slice(-60)
  let k = await apiKline(c.poolId)
  if (!k || k.length < 2) k = trades.filter(t => t.tokens > 0).map(t => ({ t: t.t, c: t.sol / t.tokens }))
  c.kline = [...k].sort((x, y) => x.t - y.t).slice(-80)
  c.activityAt = Date.now()
}

async function refreshHolders(c) {
  if (!c.supply) return
  const top = await topHolders(c.mint, c.supply, c.vaultA ? [c.vaultA] : [])
  c.holders = top.map(h => ({ ...h, dev: h.owner === c.creator }))
  c.devPct = c.holders.find(h => h.dev)?.pct || 0
  c.top10Pct = +c.holders.slice(0, 10).reduce((a, h) => a + h.pct, 0).toFixed(1)
  c.holdersAt = Date.now()
}

let busy = false
async function loop() {
  if (busy) return
  busy = true
  try {
    await refreshList()
    await refreshDiscover().catch(e => console.warn('discover', e.message))
    await refreshPools()
    // activity for the most recent 24 coins, oldest refresh first, a few per pass
    const recent = [...state.coins.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 24)
    const due = recent.sort((a, b) => (a.activityAt || 0) - (b.activityAt || 0)).slice(0, 4)
    for (const c of due) await refreshActivity(c).catch(e => console.warn('activity', c.mint, e.message))
    const dueH = recent.filter(c => Date.now() - (c.holdersAt || 0) > 90_000).slice(0, 2)
    for (const c of dueH) await refreshHolders(c).catch(e => console.warn('holders', c.mint, e.message))
  } catch (e) { console.warn('loop', e.message) }
  busy = false
}

const pub = c => ({
  mint: c.mint, poolId: c.poolId, name: c.name, symbol: c.symbol, description: c.description, image: c.image,
  twitter: c.twitter, telegram: c.telegram, website: c.website, creator: c.creator, createdAt: c.createdAt,
  priceSol: c.priceSol, mcUsd: c.mcUsd || c.apiMc || 0, curve: c.curve || 0, raisedSol: c.raisedSol, targetSol: c.targetSol,
  graduated: !!c.graduated, supply: c.supply, trades: c.trades || [], kline: c.kline || [],
  holders: c.holders || [], devPct: c.devPct ?? null, top10Pct: c.top10Pct ?? null, volumeUsd: c.volumeUsd || 0,
  likes: state.swipes[c.mint]?.likes || 0, passes: state.swipes[c.mint]?.passes || 0, saves: state.swipes[c.mint]?.saves || 0,
})

// ---------- API
app.get('/api/config', async (req, res) => {
  res.json({
    platformId: PLATFORM_ID?.toBase58() || null, admin: ADMIN?.toBase58() || null, programId: PROGRAM.toBase58(),
    network: 'mainnet', solUsd: state.solUsd, base: BASE,
  })
})

// Raydium trade API passthrough, used for coins that have graduated to a pool
app.get('/api/swap/compute/swap-base-in', async (req, res) => {
  if (limit('swap:' + ip(req), 60, 60_000)) return res.status(429).json({ error: 'rate limited' })
  try { res.json(await swapApi('/compute/swap-base-in?' + new URLSearchParams(req.query))) } catch (e) { res.status(502).json({ success: false, msg: e.message }) }
})
app.post('/api/swap/transaction/swap-base-in', async (req, res) => {
  if (limit('swap:' + ip(req), 60, 60_000)) return res.status(429).json({ error: 'rate limited' })
  try { res.json(await swapApi('/transaction/swap-base-in', req.body)) } catch (e) { res.status(502).json({ success: false, msg: e.message }) }
})

// Simulates the site's real transactions on mainnet. Read-only: nothing is signed or sent.
app.get('/api/selftest/:what', async (req, res) => {
  if (limit('selftest', 12, 60_000)) return res.status(429).json({ error: 'rate limited' })
  try { res.json(await selftest(req.params.what, req.query)) } catch (e) { res.status(500).json({ ok: false, error: String(e.message).slice(0, 400), stack: String(e.stack || '').split('\n').slice(0, 4) }) }
})

app.get('/api/discover', async (req, res) => {
  if (limit('discover', 10, 60_000)) return res.status(429).json({ error: 'rate limited' })
  try { const pools = await discoverPools(); res.json({ count: pools.length, pools, listed: state.coins.size }) } catch (e) { res.status(502).json({ error: String(e.message).slice(0, 300) }) }
})

app.get('/api/launch-config', async (req, res) => {
  try { res.json(await getLaunchConfig()) } catch (e) { res.status(502).json({ error: e.message }) }
})

app.get('/api/platform', async (req, res) => {
  try { res.json(await getPlatform()) } catch (e) { res.status(502).json({ error: e.message }) }
})

app.get('/api/cpmm-configs', async (req, res) => {
  try { res.json(await getCpmmConfigs()) } catch (e) { res.status(502).json({ error: e.message }) }
})

// Graduated Pump.fun coins are listed next to Rizz's own coins.
const pumpPub = c => ({ ...pub(c), src: 'pump', hot: !!c.hot })
app.get('/api/pump', (req, res) => {
  res.json({ rules: PUMP_RULES, updated: pump.updated, scanned: pump.scanned, error: pump.error,
    missing: pump.missing, coins: [...pump.coins.values()].map(c => ({ mint: c.mint, poolId: c.poolId, symbol: c.symbol, mcUsd: Math.round(c.mcUsd), vol24: Math.round(c.volumeUsd || 0), ageDays: +(c.ageDays || 0).toFixed(1), hot: !!c.hot, kline: (c.kline || []).length, trades: (c.trades || []).length })) })
})
app.get('/api/coins', (req, res) => {
  const list = [...state.coins.values()].filter(c => c.priceSol).map(pub)
  if (req.query.pump !== '0') list.push(...[...pump.coins.values()].filter(c => c.priceSol).map(pumpPub))
  res.json({ updated: state.updated, solUsd: state.solUsd, coins: list, upcoming: UPCOMING.filter(u => !state.coins.has(u.mint)) })
})

// One tally per visitor, coin and direction per day. Likes are sent by the site after a buy confirms.
app.post('/api/swipe', async (req, res) => {
  const { mint, dir } = req.body || {}
  if (!B58.test(mint || '') || !['r', 'l', 'u'].includes(dir) || !state.coins.has(mint)) return res.status(400).json({ error: 'bad request' })
  if (limit('swipe:' + ip(req), 40, 60_000)) return res.status(429).json({ error: 'rate limited' })
  const day = new Date().toISOString().slice(0, 10), key = `${ip(req)}|${mint}|${dir}`
  if (voted.get(key) === day) return res.json({ ok: true, counted: false })
  if (voted.size > 50_000) voted.clear()
  voted.set(key, day)
  try {
    await bumpSwipe(mint, dir)
    const r = (state.swipes[mint] ||= { likes: 0, passes: 0, saves: 0 })
    r[{ r: 'likes', l: 'passes', u: 'saves' }[dir]]++
    res.json({ ok: true, counted: true, ...r })
  } catch (e) { res.status(500).json({ error: 'could not save' }) }
})

app.get('/api/coin/:mint', async (req, res) => {
  const c = state.coins.get(req.params.mint)
  if (!c) return res.status(404).json({ error: 'not found' })
  if (Date.now() - (c.activityAt || 0) > 10_000) await refreshActivity(c).catch(() => {})
  if (Date.now() - (c.holdersAt || 0) > 60_000) await refreshHolders(c).catch(() => {})
  res.json(pub(c))
})

// Token metadata: the app uploads name, ticker, links and image before the launch transaction
app.post('/api/metadata', async (req, res) => {
  if (limit('meta:' + ip(req), 10, 3600_000)) return res.status(429).json({ error: 'Too many uploads, try again later' })
  const b = req.body || {}
  const name = String(b.name || '').trim().slice(0, 32), symbol = String(b.symbol || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)
  if (!name || !symbol) return res.status(400).json({ error: 'Name and ticker are required' })
  let image = null, mime = null
  if (b.image) {
    const m = /^data:(image\/(png|jpeg|gif|webp));base64,(.+)$/.exec(b.image)
    if (!m) return res.status(400).json({ error: 'Image must be PNG, JPG, GIF or WEBP' })
    image = Buffer.from(m[3], 'base64'); mime = m[1]
    if (image.length > 2_000_000) return res.status(400).json({ error: 'Image must be under 2 MB' })
  }
  const clean = (v, n = 200) => String(v || '').trim().slice(0, n)
  const tw = xLink(b.twitter)
  if (tw === null) return res.status(400).json({ error: 'The X link has to be an x.com or twitter.com link' })
  const id = crypto.randomBytes(9).toString('base64url')
  await saveMeta({
    id, name, symbol, description: clean(b.description, 500), twitter: tw, telegram: '',
    website: B58.test(b.mint || '') ? `${BASE}/coin/${b.mint}` : BASE, image, mime, creator: B58.test(b.creator || '') ? b.creator : null,
  })
  res.json({ id, uri: `${BASE}/m/${id}.json` })
})

app.get('/m/:id.json', async (req, res) => {
  const m = await getMeta(req.params.id)
  if (!m) return res.status(404).end()
  res.set('cache-control', 'public, max-age=31536000, immutable').json({
    name: m.name, symbol: m.symbol, description: m.description || '',
    image: m.image ? `${BASE}/m/${m.id}.img` : '',
    extensions: { twitter: m.twitter || undefined, telegram: m.telegram || undefined, website: m.website || undefined },
    createdOn: BASE,
  })
})

app.get('/m/:id.img', async (req, res) => {
  const m = await getMeta(req.params.id)
  if (!m?.image) return res.status(404).end()
  res.set('content-type', m.mime).set('cache-control', 'public, max-age=31536000, immutable').send(m.image)
})

// The app reports a confirmed launch; we only record it once the pool is on-chain under our platform
app.post('/api/launched', async (req, res) => {
  const { metaId, mint, poolId, signature, creator } = req.body || {}
  if (![mint, poolId, creator].every(v => B58.test(v || ''))) return res.status(400).json({ error: 'bad input' })
  let p = null
  for (let i = 0; i < 6 && !p; i++) { p = await verifyPool(poolId, mint).catch(() => null); if (!p) await new Promise(r => setTimeout(r, 2000)) }
  if (!p) return res.status(400).json({ error: 'Pool not found on the Rizz platform' })
  const m = metaId ? await getMeta(metaId) : null
  await saveCoin({ mint, poolId, metaId, creator: p.creator, name: m?.name, symbol: m?.symbol, signature })
  await refreshList(); await refreshPools()
  res.json({ ok: true })
})

// RPC proxy: only the read and send methods the app needs
const RPC_ALLOW = new Set(['getLatestBlockhash', 'sendTransaction', 'getAccountInfo', 'getMultipleAccounts', 'getSignatureStatuses',
  'getBalance', 'getTokenAccountsByOwner', 'getParsedTokenAccountsByOwner', 'getEpochInfo', 'getSlot', 'simulateTransaction',
  'getMinimumBalanceForRentExemption', 'getFeeForMessage', 'getTokenAccountBalance', 'getRecentPrioritizationFees',
  'getBlockHeight', 'isBlockhashValid', 'getGenesisHash', 'getVersion', 'getBlockTime'])
app.post('/api/rpc', async (req, res) => {
  if (limit('rpc:' + ip(req), 600, 60_000)) return res.status(429).json({ error: 'rate limited' })
  const body = req.body
  const calls = Array.isArray(body) ? body : [body]
  if (!calls.length || calls.length > 50 || calls.some(c => !RPC_ALLOW.has(c?.method))) return res.status(400).json({ error: 'method not allowed' })
  try {
    const r = await fetch(RPC_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    res.status(r.status).type('application/json').send(await r.text())
  } catch (e) { res.status(502).json({ error: e.message }) }
})

app.get('/healthz', (req, res) => res.json({ ok: true, coins: state.coins.size, updated: state.updated }))

// ---------- app
app.use(express.static(path.join(root, 'dist'), { index: 'index.html', maxAge: '1h' }))
// A coin's page gets its own title and link preview, including coins that have not launched yet
let indexHtml = null
const esc = v => String(v || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
app.get(/^\/coin\/([1-9A-HJ-NP-Za-km-z]{32,44})\/?$/, (req, res, next) => {
  const mint = req.params[0], live = state.coins.get(mint), up = UPCOMING.find(u => u.mint === mint), c = live || up
  if (!c) return next()
  try { indexHtml ||= fs.readFileSync(path.join(root, 'dist', 'index.html'), 'utf8') } catch { return next() }
  const title = `${c.name} ($${c.symbol}) on Rizz${live ? '' : ' · launching soon'}`
  const img = (c.image || '/pfp.png').startsWith('http') ? c.image : BASE + (c.image || '/pfp.png')
  const tags = `<title>${esc(title)}</title><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(c.description || 'Swipe right on your next coin.')}"><meta property="og:image" content="${esc(img)}"><meta property="og:url" content="${BASE}/coin/${mint}"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:image" content="${esc(img)}">`
  res.type('html').send(indexHtml.replace(/<title>[^<]*<\/title>/, '').replace(/<meta property="og:(title|description|image|url)"[^>]*>/g, '').replace(/<meta name="twitter:(card|title|image)"[^>]*>/g, '').replace('</head>', tags + '</head>'))
})
app.get(/^\/(?!api|m\/).*/, (req, res) => res.sendFile(path.join(root, 'dist', 'index.html')))

await initDb()
try { state.swipes = await listSwipes() } catch (e) { console.warn('swipes', e.message) }
app.listen(PORT, () => {
  console.log(`rizz on ${BASE} platform=${PLATFORM_ID?.toBase58() || 'not set (ADMIN_WALLET missing)'}`)
  if (!process.env.RPC_URL) console.warn('RPC_URL not set: using the public mainnet RPC, which is slow and rate limited')
})
loop(); setInterval(loop, 8000)
pumpLoop(); setInterval(pumpLoop, 20_000)
