// Transaction builders shared by the site (signed in the wallet) and the server self-test (simulated only).
// Each takes a loaded Raydium SDK instance `r` whose owner is the paying wallet, and a web3 Connection.
import { PublicKey, Keypair, VersionedTransaction } from '@solana/web3.js'
import {
  TxVersion, LAUNCHPAD_PROGRAM, LaunchpadConfig, PlatformConfig, LaunchpadPoolInitParam, getPdaLaunchpadConfigId,
} from '@raydium-io/raydium-sdk-v2'
import { NATIVE_MINT, TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from '@solana/spl-token'
import BN from 'bn.js'

export const PRIORITY = { units: 400000, microLamports: 150000 }
export const SOL = NATIVE_MINT.toBase58()
// The one Rizz curve: starts near $4K market cap and graduates near $40K.
// A 10x price move on a constant-product curve fixes the share sold at 75.97%; the SOL target follows the SOL price.
export const CURVE = { startMc: 4000, gradMc: 40000, sell: 0.7597 }
export const raiseSol = solUsd => CURVE.gradMc / (solUsd || 150) / 4.162
export const FEES = { platform: 7500, creator: 5000, lpPlatformScale: 100000 }

const platformCache = new Map()
export async function platformFeeRate(conn, platformId) {
  const k = platformId.toBase58()
  if (!platformCache.has(k)) {
    const a = await conn.getAccountInfo(platformId)
    if (!a) throw new Error('Rizz platform is not set up yet')
    platformCache.set(k, PlatformConfig.decode(a.data))
  }
  return platformCache.get(k).feeRate
}

export async function poolState(r, poolId) {
  return r.launchpad.getRpcPoolInfo({ poolId: new PublicKey(poolId) })
}

export async function buildBuy(r, conn, { mint, poolId, sol, slippageBps = 500, poolInfo }) {
  poolInfo ||= await poolState(r, poolId)
  const { transaction, extInfo } = await r.launchpad.buyToken({
    programId: LAUNCHPAD_PROGRAM, mintA: new PublicKey(mint), mintAProgram: TOKEN_PROGRAM_ID,
    mintB: poolInfo.mintB, mintBProgram: TOKEN_PROGRAM_ID, poolInfo, configInfo: poolInfo.configInfo,
    platformFeeRate: await platformFeeRate(conn, poolInfo.platformId), txVersion: TxVersion.V0,
    buyAmount: new BN(Math.round(sol * 1e9)), slippage: new BN(slippageBps),
    skipCheckMintA: true, skipCheckMintB: true, computeBudgetConfig: PRIORITY,
  })
  return { transactions: [transaction], extInfo }
}

export async function buildSell(r, conn, { mint, poolId, rawAmount, slippageBps = 800, poolInfo }) {
  poolInfo ||= await poolState(r, poolId)
  const { transaction } = await r.launchpad.sellToken({
    programId: LAUNCHPAD_PROGRAM, mintA: new PublicKey(mint), mintAProgram: TOKEN_PROGRAM_ID,
    mintB: poolInfo.mintB, mintBProgram: TOKEN_PROGRAM_ID, poolInfo, configInfo: poolInfo.configInfo,
    platformFeeRate: await platformFeeRate(conn, poolInfo.platformId), txVersion: TxVersion.V0,
    sellAmount: new BN(rawAmount), slippage: new BN(slippageBps),
    skipCheckMintA: true, skipCheckMintB: true, computeBudgetConfig: PRIORITY,
  })
  return { transactions: [transaction] }
}

// After graduation the coin trades in a Raydium pool; Raydium's trade API quotes it and builds the swap.
// `api(path, body?)` fetches from the trade API (the site goes through /api/swap on its own server).
export async function buildPoolSwap(api, { owner, inputMint, outputMint, amountRaw, slippageBps = 300 }) {
  const q = await api(`/compute/swap-base-in?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amountRaw}&slippageBps=${slippageBps}&txVersion=V0`)
  if (!q?.success) throw new Error('No Raydium route for this coin right now')
  const me = new PublicKey(owner)
  const ata = m => getAssociatedTokenAddressSync(new PublicKey(m), me).toBase58()
  const inSol = inputMint === SOL, outSol = outputMint === SOL
  const t = await api('/transaction/swap-base-in', {
    computeUnitPriceMicroLamports: String(PRIORITY.microLamports), swapResponse: q, txVersion: 'V0', wallet: me.toBase58(),
    wrapSol: inSol, unwrapSol: outSol, inputAccount: inSol ? undefined : ata(inputMint), outputAccount: outSol ? undefined : ata(outputMint),
  })
  if (!t?.success || !t.data?.length) throw new Error(t?.msg || 'Raydium could not build the swap')
  return { transactions: t.data.map(d => VersionedTransaction.deserialize(Buffer.from(d.transaction, 'base64'))), quote: q.data }
}

export async function buildLaunch(r, conn, { platformId, name, symbol, uri, buySol, solUsd }) {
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
    configId, configInfo, mintBDecimals: 9, mintBProgram: TOKEN_PROGRAM_ID, skipCheckMintB: true, platformId: pid, platformFeeRate: await platformFeeRate(conn, pid),
    txVersion: TxVersion.V0, slippage: new BN(500), buyAmount: new BN(Math.round(buy * 1e9)),
    supply: LaunchpadPoolInitParam.supply, totalSellA: new BN(Math.round(CURVE.sell * 1e9)).mul(new BN(1e6)),
    totalFundRaisingB: raise, totalLockedAmount: new BN(0), cliffPeriod: new BN(0), unlockPeriod: new BN(0),
    createOnly: !(buy > 0), extraSigners: [pair], computeBudgetConfig: { units: 600000, microLamports: 150000 },
  })
  return { transactions, signers: [pair], mint: pair.publicKey.toBase58(), poolId: extInfo.address.poolId.toBase58() }
}

export async function buildCreatePlatform(r, { owner, cpConfigId, name, web, img, feeRate = FEES.platform, creatorFeeRate = FEES.creator, platformScale = FEES.lpPlatformScale }) {
  const w = new PublicKey(owner)
  const { transaction, extInfo } = await r.launchpad.createPlatformConfig({
    programId: LAUNCHPAD_PROGRAM, platformAdmin: w, platformClaimFeeWallet: w, platformLockNftWallet: w,
    platformVestingWallet: w, cpConfigId: new PublicKey(cpConfigId), transferFeeExtensionAuth: w,
    migrateCpLockNftScale: { platformScale: new BN(platformScale), creatorScale: new BN(0), burnScale: new BN(1_000_000 - platformScale) },
    creatorFeeRate: new BN(creatorFeeRate), feeRate: new BN(feeRate), name, web, img, txVersion: TxVersion.V0,
  })
  return { transactions: [transaction], platformId: extInfo.platformId.toBase58() }
}
