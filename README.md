# Rizz

Swipe-to-trade memecoin launchpad on Solana, built as its own platform on Raydium LaunchLab.
One coin at a time: swipe right to buy, left to pass, up to save. Every buy carries a take-profit and stop-loss,
and daily limits stop rotation from coin to coin.

## How it works

- **Launches** use Raydium LaunchLab: one fixed bonding curve that starts near $4K market cap and migrates to a Raydium CPMM pool near $40K (75.97% of supply sold; SOL target set from the SOL price at launch).
- **Fees** (set once when the platform is created, on-chain):
  - Platform fee: 1% of every curve buy and sell, claimable by the admin wallet
  - Creator fee: 0.5% of every curve buy and sell, claimable by each coin's creator
  - Raydium's own protocol fee applies on top
  - At graduation: 10% of LP is locked to the platform (fee key NFT), 90% is burned
- **Trading** is non-custodial: every launch, buy and sell is signed in the user's wallet
  (Phantom, Solflare, Backpack or any Wallet Standard wallet).
- **Take-profit / stop-loss** are watched in the browser while the app is open; when one triggers,
  the app asks the wallet to approve the sell.
- **Practice mode** keeps a simulated deck for trying the app without SOL.

## Setup

1. Deploy (Render blueprint in `render.yaml`, or any Node 20+ host with Postgres).
2. Environment variables:
   - `ADMIN_WALLET` – the wallet that owns the platform and receives platform fees
   - `RPC_URL` – a mainnet RPC with your key (for example Helius). The public RPC is too rate limited.
   - `DATABASE_URL` – Postgres; without it a local JSON file is used
   - `BASE_URL` – optional, defaults to Render's external URL; used in token metadata links
3. Open `/#admin`, connect the admin wallet and press **Create the Rizz platform** (one-time, costs a little SOL).
4. Launch the first coin from the Launch tab.

## Develop

```
npm install
npm run build && npm start    # http://localhost:3000
```

Server: `server/` (Express: metadata hosting, coin index from Raydium's launch APIs with RPC fallback, RPC proxy).
App: `web/` (Vite; `web/chain.js` holds all wallet and Raydium SDK calls).

Memecoins are extremely risky. Nothing here is financial advice.
