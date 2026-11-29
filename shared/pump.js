// Pump.fun bonding-curve trades, built with Pump's official SDK. Used by the site (signed in the user's wallet)
// and by the server self-test (simulated only). SOL-quoted coins that are still on their curve.
import { PublicKey, TransactionMessage, VersionedTransaction, ComputeBudgetProgram } from '@solana/web3.js'
import BN from 'bn.js'

export const WSOL = 'So11111111111111111111111111111111111111112'
const isSol = k => { const s = k?.toBase58?.(); return !s || s === WSOL || s === '11111111111111111111111111111111' }

async function tokenProgramOf(conn, mint) {
  const info = await conn.getAccountInfo(mint)
  if (!info) throw new Error('Coin not found on-chain')
  return info.owner
}
function check(bc, quoteMint) {
  if (bc.complete) throw new Error('This coin has graduated from Pump.fun. Trading graduated Pump.fun coins on Rizz is coming soon.')
  if (!isSol(quoteMint)) throw new Error('Only SOL-priced Pump.fun coins are supported')
}
async function toTx(conn, user, ixs, units) {
  const { blockhash } = await conn.getLatestBlockhash('confirmed')
  const msg = new TransactionMessage({
    payerKey: user, recentBlockhash: blockhash,
    instructions: [ComputeBudgetProgram.setComputeUnitLimit({ units }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 200_000 }), ...ixs],
  }).compileToV0Message()
  return new VersionedTransaction(msg)
}

// P is the @pump-fun/pump-sdk module: the site passes the ESM build, the server the CommonJS one
export const makePump = (P, S) => {
const { OnlinePumpSdk, PUMP_SDK, getBuyTokenAmountFromSolAmount, getSellSolAmountFromTokenAmount } = P
async function buildPumpBuy(conn, { mint, owner, sol, slippageBps = 500 }) {
  const m = new PublicKey(mint), user = new PublicKey(owner), sdk = new OnlinePumpSdk(conn)
  const tokenProgram = await tokenProgramOf(conn, m)
  const [global, feeConfig, st] = await Promise.all([sdk.fetchGlobal(), sdk.fetchFeeConfig().catch(() => null), sdk.fetchBuyState(m, user, tokenProgram)])
  check(st.bondingCurve, st.quoteMint)
  const solAmount = new BN(Math.round(sol * 1e9))
  const amount = getBuyTokenAmountFromSolAmount({
    global, feeConfig, mintSupply: st.bondingCurve.tokenTotalSupply, bondingCurve: st.bondingCurve, amount: solAmount,
    quoteMint: st.quoteMint, quoteTransferFee: st.quoteTransferFee,
  })
  if (amount.lten(0)) throw new Error('Buy is too small')
  const ixs = await PUMP_SDK.buyInstructions({
    global, bondingCurveAccountInfo: st.bondingCurveAccountInfo, bondingCurve: st.bondingCurve,
    associatedUserAccountInfo: st.associatedUserAccountInfo, mint: m, user, amount, solAmount, slippage: slippageBps / 100, tokenProgram,
  })
  return { transactions: [await toTx(conn, user, ixs, 300_000)], tokensRaw: amount.toString() }
}

async function buildPumpSell(conn, { mint, owner, rawAmount, slippageBps = 800 }) {
  const m = new PublicKey(mint), user = new PublicKey(owner), sdk = new OnlinePumpSdk(conn)
  const tokenProgram = await tokenProgramOf(conn, m)
  const [global, feeConfig, st] = await Promise.all([sdk.fetchGlobal(), sdk.fetchFeeConfig().catch(() => null), sdk.fetchSellState(m, user, tokenProgram)])
  check(st.bondingCurve, st.quoteMint)
  const amount = new BN(String(rawAmount))
  const solAmount = getSellSolAmountFromTokenAmount({
    global, feeConfig, mintSupply: st.bondingCurve.tokenTotalSupply, bondingCurve: st.bondingCurve, amount, quoteTransferFee: st.quoteTransferFee,
  })
  const ixs = await PUMP_SDK.sellInstructions({
    global, bondingCurveAccountInfo: st.bondingCurveAccountInfo, bondingCurve: st.bondingCurve, mint: m, user, amount, solAmount,
    slippage: slippageBps / 100, tokenProgram, mayhemMode: !!st.bondingCurve.isMayhemMode, cashback: !!st.bondingCurve.isCashbackCoin,
  })
  return { transactions: [await toTx(conn, user, ixs, 250_000)], solOutLamports: solAmount.toString() }
}
// Graduated coins trade on their Pump.fun pool (PumpSwap). S is the @pump-fun/pump-sdk/swap module.
async function buildPumpPoolBuy(conn, { poolId, owner, sol, slippageBps = 500 }) {
  const user = new PublicKey(owner), amm = new S.OnlinePumpAmmSdk(conn)
  const st = await amm.swapSolanaState(new PublicKey(poolId), user)
  const ixs = await S.PUMP_AMM_SDK.buyQuoteInput(st, new BN(Math.round(sol * 1e9)), slippageBps / 100)
  return { transactions: [await toTx(conn, user, ixs, 400_000)] }
}
async function buildPumpPoolSell(conn, { poolId, owner, rawAmount, slippageBps = 800 }) {
  const user = new PublicKey(owner), amm = new S.OnlinePumpAmmSdk(conn)
  const st = await amm.swapSolanaState(new PublicKey(poolId), user)
  const ixs = await S.PUMP_AMM_SDK.sellBaseInput(st, new BN(String(rawAmount)), slippageBps / 100)
  return { transactions: [await toTx(conn, user, ixs, 400_000)] }
}
return { buildPumpBuy, buildPumpSell, buildPumpPoolBuy, buildPumpPoolSell }
}
