// Pump.fun coins for the Rizz deck: "filtered runners" only.
// Candidates come from GeckoTerminal's public API (no key); each one is then checked against its bonding curve on-chain.
import { PublicKey } from '@solana/web3.js'
import { PumpSwapSdk } from './pumpsdk.js'
import { PUMP_LIST } from './pumplist.js'
import { connection, getSolUsd } from './chain.js'
import { WSOL } from '../shared/pump.js'

const GT = 'https://api.geckoterminal.com/api/v2/networks/solana'
export const RULES = { source: 'hand-picked list', keepMs: 6 * 3600e3 }
export const pump = { coins: new Map(), updated: 0, scanned: 0, error: null, missing: [] }

// The free API is rate limited per IP and Render's IPs are shared, so calls are spaced out and retried once.
let gtAt = 0
const wait = ms => new Promise(r => setTimeout(r, ms))
async function gt(path, tries = 2) {
  for (let i = 0; i < tries; i++) {
    const gap = 2500 - (Date.now() - gtAt)
    if (gap > 0) await wait(gap)
    gtAt = Date.now()
    const r = await fetch(GT + path, { headers: { accept: 'application/json', 'user-agent': 'rizz.family/1.0' }, signal: AbortSignal.timeout(12_000) })
    if (r.ok) return r.json()
    if (r.status !== 429 || i === tries - 1) throw new Error('geckoterminal ' + r.status)
    await wait(9000)
  }
}
const num = v => Number(v) || 0

// Listed coins are hand-picked (server/pumplist.js). Each one is looked up by its Pump.fun pool.
async function scan() {
  const now = Date.now(), want = [...new Set(PUMP_LIST)]
  for (const m of [...pump.coins.keys()]) if (!want.includes(m)) pump.coins.delete(m)
  pump.missing = []
  if (!want.length) { pump.scanned = 0; pump.updated = now; pump.error = null; return }
  const poolOf = new Map()
  for (const m of want) { try { poolOf.set(PumpSwapSdk.canonicalPumpPoolPda(new PublicKey(m)).toBase58(), m) } catch { pump.missing.push(m) } }
  const pools = [...poolOf.keys()]
  let seen = 0
  for (let i = 0; i < pools.length; i += 30) {
    const j = await gt(`/pools/multi/${pools.slice(i, i + 30).join(',')}?include=base_token`).catch(e => { pump.error = e.message; return null })
    if (!j?.data) continue
    pump.error = null
    const tok = new Map((j.included || []).filter(x => x.type === 'token').map(x => [x.id, x.attributes]))
    for (const p of j.data) {
      const a = p.attributes, mint = poolOf.get(a.address), base = tok.get(p.relationships?.base_token?.data?.id)
      const price = num(a.base_token_price_native_currency)
      if (!mint || !base || base.address !== mint || !(price > 0)) continue
      seen++
      const prev = pump.coins.get(mint) || {}, createdAt = Date.parse(a.pool_created_at) || now, mcUsd = num(a.fdv_usd), priceUsd = num(a.base_token_price_usd)
      pump.coins.set(mint, {
        ...prev, mint, poolId: a.address, name: base.name, symbol: base.symbol, image: base.image_url && !/missing/.test(base.image_url) ? base.image_url : '',
        createdAt, ageDays: (now - createdAt) / 864e5, mcUsd, priceSol: price, volH1: num(a.volume_usd?.h1), volumeUsd: num(a.volume_usd?.h24), reserveUsd: num(a.reserve_in_usd),
        src: 'pump', venue: 'amm', graduated: true, curve: 100, supply: priceUsd ? mcUsd / priceUsd : 1e9, website: 'https://pump.fun/coin/' + mint, hot: true, hotAt: now,
      })
    }
  }
  for (const m of want) if (!pump.coins.has(m) && !pump.missing.includes(m)) pump.missing.push(m)
  pump.scanned = seen; pump.updated = now
}

// One call refreshes the price of every listed coin between scans
async function prices() {
  const list = [...pump.coins.values()].filter(c => c.hot).slice(0, 30)
  if (!list.length) return
  const j = await gt(`/pools/multi/${list.map(c => c.poolId).join(',')}`, 1)
  for (const p of j?.data || []) {
    const a = p.attributes, c = list.find(x => x.poolId === a.address)
    if (!c) continue
    const price = num(a.base_token_price_native_currency)
    if (price > 0) Object.assign(c, { priceSol: price, mcUsd: num(a.fdv_usd) || c.mcUsd, volumeUsd: num(a.volume_usd?.h24) || c.volumeUsd, pricedAt: Date.now() })
  }
}

async function activity(c) {
  const solUsd = await getSolUsd()
  const o = await gt(`/pools/${c.poolId}/ohlcv/minute?aggregate=1&limit=80&currency=token`)
  const list = o?.data?.attributes?.ohlcv_list || []
  c.kline = list.map(r => ({ t: r[0] * 1000, c: num(r[4]) })).filter(x => x.c > 0).sort((a, b) => a.t - b.t)
  const t = await gt(`/pools/${c.poolId}/trades`)
  c.trades = (t?.data || []).map(x => x.attributes).map(a => ({
    t: Date.parse(a.block_timestamp), side: a.kind === 'sell' ? 's' : 'b', sol: num(a.volume_in_usd) / (solUsd || 1), owner: a.tx_from_address, sig: a.tx_hash,
  })).filter(x => x.t && x.sol > 0).sort((a, b) => a.t - b.t).slice(-60)
  c.activityAt = Date.now()
}

let busy = false, lastScan = 0
export async function pumpLoop() {
  if (busy) return
  busy = true
  try {
    if (Date.now() - lastScan > 90_000) { lastScan = Date.now(); await scan() }
    else await prices().catch(e => { pump.error = e.message })
    const due = [...pump.coins.values()].filter(c => c.hot).sort((a, b) => (a.activityAt || 0) - (b.activityAt || 0)).slice(0, 1)
    for (const c of due) await activity(c).catch(e => { pump.error = e.message })
  } catch (e) { pump.error = e.message; console.warn('pump', e.message) }
  busy = false
}
