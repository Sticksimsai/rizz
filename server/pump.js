// Pump.fun coins for the Rizz deck: "filtered runners" only.
// Candidates come from GeckoTerminal's public API (no key); each one is then checked against its bonding curve on-chain.
import { PublicKey } from '@solana/web3.js'
import { PumpSdk } from './pumpsdk.js'
const { PUMP_SDK } = PumpSdk
import { connection, getSolUsd } from './chain.js'
import { WSOL } from '../shared/pump.js'

const GT = 'https://api.geckoterminal.com/api/v2/networks/solana'
// A Pump.fun curve runs from about $2K to about $30K market cap at today's SOL price, then the coin graduates to a pool.
// Until graduated coins can be traded here, the bar for on-curve coins is $6K.
export const RULES = { minMcUsd: 6_000, minVolH1Usd: 1_000, max: 12, keepMs: 6 * 3600e3 }
const CURVE_TOKENS = 793_100_000e6 // tokens sold on a standard Pump.fun curve
export const pump = { coins: new Map(), updated: 0, scanned: 0, error: null }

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

async function scan() {
  const found = new Map()
  const paths = [1, 2].map(p => `/trending_pools?duration=1h&page=${p}&include=base_token`)
  for (const sort of ['h24_volume_usd_desc', 'h24_tx_count_desc']) for (const page of [1, 2]) paths.push(`/dexes/pump-fun/pools?page=${page}&sort=${sort}&include=base_token`)
  for (const path of paths) {
    const j = await gt(path).catch(e => { pump.error = e.message; return null })
    if (!j) continue
    const tok = new Map((j.included || []).filter(x => x.type === 'token').map(x => [x.id, x.attributes]))
    for (const p of j.data || []) {
      const a = p.attributes, base = tok.get(p.relationships?.base_token?.data?.id)
      if (!base || p.relationships?.dex?.data?.id !== 'pump-fun' || p.relationships?.quote_token?.data?.id !== 'solana_' + WSOL) continue
      found.set(base.address, {
        mint: base.address, poolId: a.address, name: base.name, symbol: base.symbol, image: base.image_url && !/missing/.test(base.image_url) ? base.image_url : '',
        createdAt: Date.parse(a.pool_created_at) || Date.now(), mcGt: num(a.fdv_usd), volH1: num(a.volume_usd?.h1), volumeUsd: num(a.volume_usd?.h24),
        reserveUsd: num(a.reserve_in_usd),
      })
    }
  }
  pump.scanned = found.size
  if (found.size) pump.error = null
  const cands = [...found.values()].filter(c => c.mcGt >= RULES.minMcUsd && c.volH1 >= RULES.minVolH1Usd && c.reserveUsd > 0)
    .sort((a, b) => b.volH1 - a.volH1).slice(0, RULES.max * 2)
  const keep = new Set([...cands.map(c => c.mint), ...pump.coins.keys()])
  const all = [...keep].map(m => found.get(m) || pump.coins.get(m)).filter(Boolean)
  if (!all.length) { pump.updated = Date.now(); return }
  const solUsd = await getSolUsd()
  const infos = await connection.getMultipleAccountsInfo(all.map(c => new PublicKey(c.poolId)))
  let hot = 0
  all.forEach((c, i) => {
    const prev = pump.coins.get(c.mint) || {}
    let bc = null
    try { bc = infos[i] && PUMP_SDK.decodeBondingCurve(infos[i]) } catch {}
    if (!bc) return
    const vq = Number(bc.virtualQuoteReserves), vt = Number(bc.virtualTokenReserves), supply = Number(bc.tokenTotalSupply) / 1e6
    const priceSol = vt ? (vq / 1e9) / (vt / 1e6) : 0
    const isHot = !bc.complete && cands.some(x => x.mint === c.mint) && hot < RULES.max
    if (isHot) hot++
    pump.coins.set(c.mint, {
      ...prev, ...c, src: 'pump', priceSol, supply, mcUsd: priceSol * supply * solUsd, graduated: !!bc.complete,
      curve: bc.complete ? 100 : Math.max(0, Math.min(100, (1 - Number(bc.realTokenReserves) / CURVE_TOKENS) * 100)),
      raisedSol: Number(bc.realQuoteReserves) / 1e9, creator: bc.creator.toBase58(), website: 'https://pump.fun/coin/' + c.mint,
      hot: isHot, hotAt: isHot ? Date.now() : prev.hotAt || 0,
    })
  })
  for (const [m, c] of pump.coins) if (Date.now() - (c.hotAt || 0) > RULES.keepMs) pump.coins.delete(m)
  pump.updated = Date.now()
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
    if (Date.now() - lastScan > 120_000) { lastScan = Date.now(); await scan() }
    const due = [...pump.coins.values()].filter(c => c.hot).sort((a, b) => (a.activityAt || 0) - (b.activityAt || 0)).slice(0, 2)
    for (const c of due) await activity(c).catch(e => { pump.error = e.message })
  } catch (e) { pump.error = e.message; console.warn('pump', e.message) }
  busy = false
}
