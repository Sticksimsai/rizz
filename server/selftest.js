// Builds the same transactions the site builds and simulates them on mainnet. Nothing is signed or sent.
import { PublicKey } from '@solana/web3.js'
import { Raydium } from '@raydium-io/raydium-sdk-v2'
import { connection, PLATFORM_ID, ADMIN, getCpmmConfigs, getSolUsd } from './chain.js'
import { buildBuy, buildSell, buildPoolSwap, buildLaunch, buildCreatePlatform, SOL } from '../shared/build.js'

const SWAP_HOST = 'https://transaction-v1.raydium.io'
export async function swapApi(path, body) {
  const r = await fetch(SWAP_HOST + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined)
  return r.json()
}
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

const sdkFor = owner => Raydium.load({
  connection, owner: new PublicKey(owner), cluster: 'mainnet', disableFeatureCheck: true, disableLoadToken: true, blockhashCommitment: 'confirmed',
}).then(r => { const o = r.api.fetchLaunchConfigs.bind(r.api); r.api.fetchLaunchConfigs = async () => { try { return await o() } catch { return [] } }; return r })

async function sim(txs) {
  const out = []
  for (const tx of txs) {
    const { value } = await connection.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed' })
    out.push({ ok: !value.err, err: value.err || undefined, units: value.unitsConsumed, logs: value.err ? (value.logs || []).slice(-8) : undefined })
  }
  return { ok: out.every(o => o.ok), txs: out }
}

// A wallet with SOL to stand in as the payer: simulation needs a funded fee payer, it never needs its signature.
async function funded(candidates) {
  for (const c of candidates) { try { if ((await connection.getBalance(new PublicKey(c))) > 2e8) return c } catch {} }
  return null
}
async function samplePool(want) {
  // any LaunchLab coin still on its curve, newest first, with some trading
  const r = await fetch('https://launch-mint-v1.raydium.io/get/list?sort=lastTrade&size=30&mintType=default&includeNsfw=false')
  const rows = (await r.json())?.data?.rows || []
  if (want) return rows.find(x => x.mint === want) || { mint: want }
  return rows.find(x => x.poolId && Number(x.finishingRate ?? 0) < 80) || rows[0]
}
async function holderOf(mint, skip) {
  const big = await connection.getTokenLargestAccounts(new PublicKey(mint))
  for (const a of big.value.slice(0, 12)) {
    const info = await connection.getParsedAccountInfo(a.address)
    const owner = info.value?.data?.parsed?.info?.owner
    if (!owner || skip.includes(owner)) continue
    const acc = await connection.getAccountInfo(new PublicKey(owner))
    if (acc && acc.owner.toBase58() === '11111111111111111111111111111111' && acc.lamports > 5e6) return { owner, raw: a.amount }
  }
  return null
}

export async function selftest(what, q = {}) {
  const res = { what, at: new Date().toISOString() }
  const rich = await funded([q.payer, ADMIN?.toBase58(), '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9', '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM'].filter(Boolean))
  if (what === 'platform') {
    if (!ADMIN) throw new Error('ADMIN_WALLET not set')
    const bal = await connection.getBalance(ADMIN)
    const cfgs = await getCpmmConfigs()
    const as = bal > 5e7 ? ADMIN.toBase58() : rich
    if (!as) throw new Error('no funded payer')
    res.simulatedAs = as === ADMIN.toBase58() ? 'admin wallet' : 'stand-in wallet (admin wallet has no SOL yet)'
    const r = await sdkFor(as)
    const b = await buildCreatePlatform(r, { owner: as, cpConfigId: q.cp || cfgs[0].id, name: 'Rizz', web: 'https://rizz.family', img: 'https://rizz.family/logo.svg' })
    return { ...res, adminSol: bal / 1e9, platformId: b.platformId, ...(await sim(b.transactions)) }
  }
  if (what === 'buy' || what === 'sell') {
    const row = await samplePool(q.mint)
    if (!row?.poolId) throw new Error('no sample pool')
    res.coin = { mint: row.mint, poolId: row.poolId, symbol: row.symbol, platform: row.platformInfo?.name }
    if (what === 'buy') {
      if (!rich) throw new Error('no funded payer')
      const r = await sdkFor(rich)
      const b = await buildBuy(r, connection, { mint: row.mint, poolId: row.poolId, sol: 0.05 })
      return { ...res, payer: rich, ...(await sim(b.transactions)) }
    }
    const h = await holderOf(row.mint, [row.poolId])
    if (!h) throw new Error('no holder wallet found to simulate a sell')
    const r = await sdkFor(h.owner)
    const b = await buildSell(r, connection, { mint: row.mint, poolId: row.poolId, rawAmount: (BigInt(h.raw) / 10n).toString() })
    return { ...res, payer: h.owner, ...(await sim(b.transactions)) }
  }
  if (what === 'swap') {
    if (!rich) throw new Error('no funded payer')
    const b = await buildPoolSwap(swapApi, { owner: rich, inputMint: SOL, outputMint: q.mint || USDC, amountRaw: '50000000' })
    return { ...res, payer: rich, out: b.quote?.outputAmount, ...(await sim(b.transactions)) }
  }
  if (what === 'launch') {
    if (!PLATFORM_ID) throw new Error('ADMIN_WALLET not set')
    if (!rich) throw new Error('no funded payer')
    const r = await sdkFor(rich)
    const b = await buildLaunch(r, connection, { platformId: PLATFORM_ID.toBase58(), name: 'Self Test', symbol: 'TEST', uri: 'https://rizz.family/m/selftest.json', buySol: Number(q.buy || 0.1), solUsd: await getSolUsd() })
    return { ...res, payer: rich, mint: b.mint, ...(await sim(b.transactions)) }
  }
  throw new Error('unknown test')
}
