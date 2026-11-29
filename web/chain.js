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

export const conn = new Connection(location.origin + '/api/rpc', { commitment: 'confirmed', disableRetryOnRateLimit: true })
const CHAIN = 'solana:mainnet'
const PRIORITY = { units: 400000, microLamports: 150000 }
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

const platformCache = new Map()
async function platformFeeRate(platformId) {
  const k = platformId.toBase58()
  if (!platformCache.has(k)) {
    const a = await conn.getAccountInfo(platformId)
    if (!a) throw new Error('Rizz platform is not set up yet')
    platformCache.set(k, PlatformConfig.decode(a.data))
  }
  return platformCache.get(k).feeRate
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

export async function buy({ mint, poolId }, sol, slippageBps = 500, onStatus) {
  const r = await sdk()
  onStatus?.('build')
  const poolInfo = await r.launchpad.getRpcPoolInfo({ poolId: new PublicKey(poolId) })
  const { transaction, extInfo } = await r.launchpad.buyToken({
    programId: LAUNCHPAD_PROGRAM, mintA: new PublicKey(mint), mintAProgram: TOKEN_PROGRAM_ID,
    mintB: poolInfo.mintB, mintBProgram: TOKEN_PROGRAM_ID, poolInfo, configInfo: poolInfo.configInfo,
    platformFeeRate: await platformFeeRate(poolInfo.platformId), txVersion: TxVersion.V0,
    buyAmount: new BN(Math.round(sol * 1e9)), slippage: new BN(slippageBps),
    skipCheckMintA: true, skipCheckMintB: true, computeBudgetConfig: PRIORITY,
  })
  const [sig] = await signSend([transaction], [], onStatus)
  return { sig, expectedOut: extInfo?.decimalOutAmount?.toString?.() }
}

export async function sell({ mint, poolId }, rawAmount, slippageBps = 500, onStatus) {
  const r = await sdk()
  onStatus?.('build')
  const poolInfo = await r.launchpad.getRpcPoolInfo({ poolId: new PublicKey(poolId) })
  if (poolInfo.status !== 0) throw new Error('This coin has moved to a Raydium pool. Sell it on raydium.io.')
  const { transaction } = await r.launchpad.sellToken({
    programId: LAUNCHPAD_PROGRAM, mintA: new PublicKey(mint), mintAProgram: TOKEN_PROGRAM_ID,
    mintB: poolInfo.mintB, mintBProgram: TOKEN_PROGRAM_ID, poolInfo, configInfo: poolInfo.configInfo,
    platformFeeRate: await platformFeeRate(poolInfo.platformId), txVersion: TxVersion.V0,
    sellAmount: new BN(rawAmount), slippage: new BN(slippageBps),
    skipCheckMintA: true, skipCheckMintB: true, computeBudgetConfig: PRIORITY,
  })
  const [sig] = await signSend([transaction], [], onStatus)
  return { sig }
}

// The one Rizz curve: starts near $4K market cap and graduates near $40K.
// A 10x price move on a constant-product curve fixes the share sold at 75.97%; the SOL target follows the SOL price.
export const CURVE = { startMc: 4000, gradMc: 40000, sell: 0.7597 }
export const raiseSol = solUsd => CURVE.gradMc / (solUsd || 150) / 4.162

export async function launch({ platformId, name, symbol, uri, buySol, solUsd }, onStatus) {
  const r = await sdk()
  onStatus?.('build')
  const pair = Keypair.generate()
  const programId = LAUNCHPAD_PROGRAM
  const pid = new PublicKey(platformId)
  const configId = getPdaLaunchpadConfigId(programId, NATIVE_MINT, 0, 0).publicKey
  const cfgAcc = await conn.getAccountInfo(configId)
  if (!cfgAcc) throw new Error('LaunchLab config not found')
  const configInfo = LaunchpadConfig.decode(cfgAcc.data)
  const buy = Math.max(0, Number(buySol) || 0)
  let raise = new BN(Math.round(raiseSol(solUsd) * 1e9))
  if (configInfo.minFundRaisingB && raise.lt(configInfo.minFundRaisingB)) raise = configInfo.minFundRaisingB
  const { transactions, extInfo } = await r.launchpad.createLaunchpad({
    programId, mintA: pair.publicKey, decimals: 6, name, symbol, uri, migrateType: 'cpmm',
    configId, configInfo, mintBDecimals: 9, mintBProgram: TOKEN_PROGRAM_ID, skipCheckMintB: true, platformId: pid, platformFeeRate: await platformFeeRate(pid),
    txVersion: TxVersion.V0, slippage: new BN(500), buyAmount: new BN(Math.round(buy * 1e9)),
    supply: LaunchpadPoolInitParam.supply, totalSellA: new BN(Math.round(CURVE.sell * 1e9)).mul(new BN(1e6)),
    totalFundRaisingB: raise, totalLockedAmount: new BN(0), cliffPeriod: new BN(0), unlockPeriod: new BN(0),
    createOnly: !(buy > 0), extraSigners: [pair], computeBudgetConfig: { units: 600000, microLamports: 150000 },
  })
  const sigs = await signSend(transactions, [pair], onStatus)
  return { mint: pair.publicKey.toBase58(), poolId: extInfo.address.poolId.toBase58(), sig: sigs[0] }
}

// ----- platform admin and fee claims
export async function createPlatform({ cpConfigId, name, web, img, feeRate = 10000, creatorFeeRate = 5000, platformScale = 100000 }, onStatus) {
  const r = await sdk()
  const w = me()
  const { transaction, extInfo } = await r.launchpad.createPlatformConfig({
    programId: LAUNCHPAD_PROGRAM, platformAdmin: w, platformClaimFeeWallet: w, platformLockNftWallet: w,
    platformVestingWallet: w, cpConfigId: new PublicKey(cpConfigId), transferFeeExtensionAuth: w,
    migrateCpLockNftScale: { platformScale: new BN(platformScale), creatorScale: new BN(0), burnScale: new BN(1_000_000 - platformScale) },
    creatorFeeRate: new BN(creatorFeeRate), feeRate: new BN(feeRate), name, web, img, txVersion: TxVersion.V0,
  })
  const [sig] = await signSend([transaction], [], onStatus)
  return { sig, platformId: extInfo.platformId.toBase58() }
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
