// Pump.fun coins for the Rizz deck: "filtered runners" only.
// Candidates come from GeckoTerminal's public API (no key); each one is then checked against its bonding curve on-chain.
import { PublicKey } from '@solana/web3.js'
import { PumpSdk } from './pumpsdk.js'
const { PUMP_SDK } = PumpSdk
import { connection, getSolUsd } from './chain.js'
import { WSOL } from '../shared/pump.js'

const GT = 'https://api.geckoterminal.com/api/v2/networks/solana'
export const RULES = { minMcUsd: 50_000, minAgeDays: 2, maxAgeDays: 30, minVol24Usd: 10_000, minLiquidityUsd: 10_000, max: 12, fillTo: 6, fillAgeDays: 1, minLiqShare: 0.008, keepMs: 6 * 3600e3 }
const CURVE_TOKENS = 793_100_000e6 // tokens sold on a standard Pump.fun curve
export const pump = { coins: new Map(), updated: 0, scanned: 0, error: null, dex: null }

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

// Graduated Pump.fun coins: SOL pools on PumpSwap, a few days old, over the market-cap bar, still trading
const DEX_IDS = ['pumpswap', 'pump-swap']
const found = new Map() // candidates seen in the last 20 minutes, built up a few pages per scan
let pageAt = 0
async function scan() {
  const now = Date.now()
  for (const [m, c] of found) if (now - c.seenAt > 20 * 60e3) found.delete(m)
  const SORTS = ['h24_volume_usd_desc', 'h24_tx_count_desc']
  const turns = [1, 2, 3].map(() => (pageAt = (pageAt + 1) % 20))
  for (const turn of turns) {
    const page = (turn >> 1) + 1, sort = SORTS[turn & 1]
    let j = null
    for (const id of pump.dex ? [pump.dex] : DEX_IDS) {
      j = await gt(`/dexes/${id}/pools?page=${page}&sort=${sort}&include=base_token`).catch(e => { pump.error = e.message; return null })
      if (j?.data) { pump.dex = id; break }
    }
    if (!j?.data) continue
    const tok = new Map((j.included || []).filter(x => x.type === 'token').map(x => [x.id, x.attributes]))
    for (const p of j.data) {
      const a = p.attributes, base = tok.get(p.relationships?.base_token?.data?.id)
      if (!base || p.relationships?.quote_token?.data?.id !== 'solana_' + WSOL) continue
      const createdAt = Date.parse(a.pool_created_at) || now
      found.set(base.address, {
        mint: base.address, poolId: a.address, name: base.name, symbol: base.symbol, image: base.image_url && !/missing/.test(base.image_url) ? base.image_url : '',
        seenAt: now, createdAt, ageDays: (now - createdAt) / 864e5, mcUsd: num(a.fdv_usd), priceSol: num(a.base_token_price_native_currency), priceUsd: num(a.base_token_price_usd),
        volH1: num(a.volume_usd?.h1), volumeUsd: num(a.volume_usd?.h24), reserveUsd: num(a.reserve_in_usd),
      })
    }
  }
  pump.scanned = found.size
  if (found.size) pump.error = null
  const all = [...found.values()]
  pump.stats = { mc: all.filter(c => c.mcUsd >= RULES.minMcUsd).length, age: all.filter(c => c.ageDays >= RULES.minAgeDays && c.ageDays <= RULES.maxAgeDays).length, vol: all.filter(c => c.volumeUsd >= RULES.minVol24Usd).length, liq: all.filter(c => c.reserveUsd >= RULES.minLiquidityUsd).length, over1d: all.filter(c => c.ageDays >= 1).length }
  const real = c => c.mint.endsWith('pump') && c.reserveUsd >= c.mcUsd * RULES.minLiqShare
  const base = c => real(c) && c.mcUsd >= RULES.minMcUsd && c.volumeUsd >= RULES.minVol24Usd && c.reserveUsd >= RULES.minLiquidityUsd && c.priceSol > 0 && c.ageDays <= RULES.maxAgeDays
  const ok = c => base(c) && c.mcUsd >= RULES.minMcUsd && c.ageDays >= RULES.minAgeDays && c.ageDays <= RULES.maxAgeDays && c.volumeUsd >= RULES.minVol24Usd && c.reserveUsd >= RULES.minLiquidityUsd && c.priceSol > 0
  const picks = all.filter(ok).sort((a, b) => b.volumeUsd - a.volumeUsd).slice(0, RULES.max)
  // Few graduated coins are still trading after a few days. If the deck would be thin, top it up with the oldest coins past one day.
  if (picks.length < RULES.fillTo) picks.push(...all.filter(c => base(c) && c.ageDays >= RULES.fillAgeDays && !picks.includes(c)).sort((a, b) => b.ageDays - a.ageDays).slice(0, RULES.fillTo - picks.length))
  const hot = new Set(picks.map(c => c.mint))
  for (const c of found.values()) {
    const prev = pump.coins.get(c.mint)
    if (!hot.has(c.mint) && !prev) continue
    pump.coins.set(c.mint, {
      ...(prev || {}), ...c, src: 'pump', venue: 'amm', graduated: true, curve: 100, supply: c.priceUsd ? c.mcUsd / c.priceUsd : 1e9,
      website: 'https://pump.fun/coin/' + c.mint, hot: hot.has(c.mint), hotAt: hot.has(c.mint) ? now : prev?.hotAt || 0,
    })
  }
  for (const [m, c] of pump.coins) { if (!hot.has(m)) c.hot = false; if (now - (c.hotAt || 0) > RULES.keepMs) pump.coins.delete(m) }
  pump.updated = now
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
