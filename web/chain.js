// Wallet connection and Raydium LaunchLab transactions for Rizz (Solana mainnet).
// Transactions are built with the Raydium SDK, signed in the user's wallet and sent through /api/rpc.
import { Connection, PublicKey, Keypair } from '@solana/web3.js'
import {
  Raydium, TxVersion, LAUNCHPAD_PROGRAM, LaunchpadConfig, PlatformConfig, LaunchpadPoolInitParam,
  getPdaLaunchpadConfigId, getPdaCreatorVault, getPdaPlatformVault,
} from '@raydium-io/raydium-sdk-v2'
import { NATIVE_MINT, TOKEN_PROGRAM_ID } from '@solana/spl-token'
import BN from 'bn.js'
import { getWallets } from '@wallet-standard/app'
import { buildBuy, buildSell, buildPoolSwap, buildLaunch, buildCreatePlatform, poolState, SOL, CURVE, raiseSol } from '../shared/build.js'
import * as PumpSdk from '@pump-fun/pump-sdk'
import * as PumpSwapSdk from '@pump-fun/pump-sdk/swap'
import { makePump } from '../shared/pump.js'
const { buildPumpBuy, buildPumpSell, buildPumpPoolBuy, buildPumpPoolSell } = makePump(PumpSdk, PumpSwapSdk)
export { CURVE, raiseSol }

export const conn = new Connection(location.origin + '/api/rpc', { commitment: 'confirmed', disableRetryOnRateLimit: true })
const CHAIN = 'solana:mainnet'
let wallet = null, account = null, ray = null
const subs = new Set()
const emit = () => subs.forEach(f => f(address()))

export const address = () => account?.address || null
export const walletName = () => wallet?.name || null
export const onChange = f => { subs.add(f); return () => subs.delete(f) }

const usable = w => w.features['standard:connect'] && w.features['solana:signTransaction'] && w.chains.some(c => c.startsWith('solana:'))
export const listWallets = () => getWallets().get().filter(usable)
export const onWalletsRegistered = f => getWallets().on('register', f)

export async function connect(w, silent = false) {
  const { accounts } = await w.features['standard:connect'].connect(silent ? { silent: true } : undefined)
  if (!accounts?.length) throw new Error('No account in wallet')
  wallet = w; account = accounts[0]; ray = null
  try { localStorage.setItem('rizz.wallet', w.name) } catch {}
  w.features['standard:events']?.on('change', ({ accounts: a }) => {
    if (!a) return
    account = a[0] || null; ray = null
    if (!account) wallet = null
    emit()
  })
  emit()
  return account.address
}

export async function autoConnect() {
  let name = null
  try { name = localStorage.getItem('rizz.wallet') } catch {}
  if (!name) return null
  const w = listWallets().find(x => x.name === name)
  if (!w) return null
  try { return await connect(w, true) } catch { return null }
}

export async function disconnect() {
  try { await wallet?.features['standard:disconnect']?.disconnect() } catch {}
  wallet = null; account = null; ray = null
  try { localStorage.removeItem('rizz.wallet') } catch {}
  emit()
}

const need = () => { if (!account) throw new Error('Connect a wallet first') }
const me = () => new PublicKey(account.address)

async function sdk() {
  need()
  if (!ray) ray = await Raydium.load({
    connection: conn, owner: me(), cluster: 'mainnet',
    disableFeatureCheck: true, disableLoadToken: true, blockhashCommitment: 'confirmed',
  })
  // createLaunchpad looks up Raydium's default curve params over HTTP; we pass them explicitly, so a failed lookup is fine
  const orig = ray.api.fetchLaunchConfigs.bind(ray.api)
  ray.api.fetchLaunchConfigs = async () => { try { return await orig() } catch { return [] } }
  return ray
}

async function confirm(sig, raw) {
  const start = Date.now()
  let lastSend = start
  while (Date.now() - start < 90_000) {
    await new Promise(r => setTimeout(r, 1500))
    const { value } = await conn.getSignatureStatuses([sig])
    const s = value[0]
    if (s?.err) throw new Error('Transaction failed on-chain: ' + JSON.stringify(s.err))
    if (s && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) return sig
    if (Date.now() - lastSend > 6000) { lastSend = Date.now(); conn.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 0 }).catch(() => {}) }
  }
  throw new Error('Not confirmed in time. Check your wallet history before trying again.')
}

// Sign every transaction in the wallet in one prompt, then send them in order
async function signSend(txs, extraSigners = [], onStatus) {
  need()
  for (const tx of txs) if (extraSigners.length) { try { tx.sign(extraSigners) } catch {} }
  onStatus?.('sign')
  const feat = wallet.features['solana:signTransaction']
  const outs = await feat.signTransaction(...txs.map(tx => ({ account, transaction: tx.serialize(), chain: CHAIN })))
  const sigs = []
  for (const o of outs) {
    const raw = o.signedTransaction
    const sig = await conn.sendRawTransaction(raw, { skipPreflight: false, preflightCommitment: 'confirmed', maxRetries: 3 })
    onStatus?.('sent', sig)
    await confirm(sig, raw)
    sigs.push(sig)
  }
  onStatus?.('confirmed', sigs[sigs.length - 1])
  return sigs
}

export async function solBalance() {
  if (!account) return 0
  return (await conn.getBalance(me())) / 1e9
}

export async function tokenBalance(mint) {
  need()
  const r = await conn.getParsedTokenAccountsByOwner(me(), { mint: new PublicKey(mint) })
  let raw = 0n, ui = 0, decimals = 6
  for (const a of r.value) {
    const t = a.account.data.parsed.info.tokenAmount
    raw += BigInt(t.amount); ui += Number(t.uiAmount || 0); decimals = t.decimals
  }
  return { raw: raw.toString(), ui, decimals }
}

const swapApi = async (path, body) => {
  const r = await fetch('/api/swap' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined)
  return r.json()
}

// On the curve the trade goes through LaunchLab; after graduation it goes through the coin's Raydium pool.
export async function buy({ mint, poolId, src, grad }, sol, slippageBps = 500, onStatus) {
  if (src === 'pump') {
    need(); onStatus?.('build')
    const b = grad ? await buildPumpPoolBuy(conn, { poolId, owner: address(), sol, slippageBps }) : await buildPumpBuy(conn, { mint, owner: address(), sol, slippageBps })
    const sigs = await signSend(b.transactions, [], onStatus)
    return { sig: sigs[sigs.length - 1] }
  }
  const r = await sdk()
  onStatus?.('build')
  const poolInfo = await poolState(r, poolId)
  const b = poolInfo.status === 0
    ? await buildBuy(r, conn, { mint, poolId, sol, slippageBps, poolInfo })
    : await buildPoolSwap(swapApi, { owner: address(), inputMint: SOL, outputMint: mint, amountRaw: String(Math.round(sol * 1e9)), slippageBps })
  const sigs = await signSend(b.transactions, [], onStatus)
  return { sig: sigs[sigs.length - 1] }
}

export async function sell({ mint, poolId, src, grad }, rawAmount, slippageBps = 800, onStatus) {
  if (src === 'pump') {
    need(); onStatus?.('build')
    const b = grad ? await buildPumpPoolSell(conn, { poolId, owner: address(), rawAmount, slippageBps }) : await buildPumpSell(conn, { mint, owner: address(), rawAmount, slippageBps })
    const sigs = await signSend(b.transactions, [], onStatus)
    return { sig: sigs[sigs.length - 1] }
  }
  const r = await sdk()
  onStatus?.('build')
  const poolInfo = await poolState(r, poolId)
  const b = poolInfo.status === 0
    ? await buildSell(r, conn, { mint, poolId, rawAmount, slippageBps, poolInfo })
    : await buildPoolSwap(swapApi, { owner: address(), inputMint: mint, outputMint: SOL, amountRaw: String(rawAmount), slippageBps })
  const sigs = await signSend(b.transactions, [], onStatus)
  return { sig: sigs[sigs.length - 1] }
}

export const newMint = () => Keypair.generate()
export async function launch(args, onStatus) {
  const r = await sdk()
  onStatus?.('build')
  const b = await buildLaunch(r, conn, args)
  const sigs = await signSend(b.transactions, b.signers, onStatus)
  return { mint: b.mint, poolId: b.poolId, sig: sigs[0] }
}

// ----- platform admin and fee claims
export async function createPlatform({ cpConfigId, name, web, img }, onStatus) {
  const r = await sdk()
  const b = await buildCreatePlatform(r, { owner: address(), cpConfigId, name, web, img })
  const [sig] = await signSend(b.transactions, [], onStatus)
  return { sig, platformId: b.platformId }
}

export async function claimPlatformFees(platformId, onStatus) {
  const r = await sdk()
  const { transaction } = await r.launchpad.claimVaultPlatformFee({
    programId: LAUNCHPAD_PROGRAM, platformId: new PublicKey(platformId), mintB: NATIVE_MINT,
    claimFeeWallet: me(), txVersion: TxVersion.V0,
  })
  const [sig] = await signSend([transaction], [], onStatus)
  return sig
}

export async function creatorFeesOwed() {
  if (!account) return 0
  try {
    const v = getPdaCreatorVault(LAUNCHPAD_PROGRAM, me(), NATIVE_MINT).publicKey
    const b = await conn.getTokenAccountBalance(v)
    return Number(b.value.uiAmount || 0)
  } catch { return 0 }
}

export async function claimCreatorFees(onStatus) {
  const r = await sdk()
  const { transaction } = await r.launchpad.claimCreatorFee({ programId: LAUNCHPAD_PROGRAM, mintB: NATIVE_MINT, txVersion: TxVersion.V0 })
  const [sig] = await signSend([transaction], [], onStatus)
  return sig
}

export const platformVault = platformId => getPdaPlatformVault(LAUNCHPAD_PROGRAM, new PublicKey(platformId), NATIVE_MINT).publicKey.toBase58()
