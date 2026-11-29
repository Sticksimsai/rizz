// Pump's SDK is loaded through CommonJS on the server: its ESM build does not import cleanly under Node.
import { createRequire } from 'node:module'
export const PumpSdk = createRequire(import.meta.url)('@pump-fun/pump-sdk')
export const PumpSwapSdk = createRequire(import.meta.url)('@pump-fun/pump-sdk/swap')
