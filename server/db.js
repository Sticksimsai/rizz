// Storage for token metadata and the registry of coins launched through Rizz.
// Uses Postgres when DATABASE_URL is set (Render), otherwise a JSON file for local dev.
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const url = process.env.DATABASE_URL
let pool = null
let file = null
let mem = { meta: {}, coins: {} }

export async function initDb() {
  if (url) {
    pool = new pg.Pool({ connectionString: url, ssl: url.includes('localhost') ? false : { rejectUnauthorized: false } })
    await pool.query(`
      create table if not exists meta (
        id text primary key,
        name text not null, symbol text not null, description text,
        twitter text, telegram text, website text,
        image bytea, mime text,
        creator text, created_at timestamptz default now()
      );
      create table if not exists coins (
        mint text primary key,
        pool_id text not null, meta_id text, creator text,
        name text, symbol text, signature text,
        created_at timestamptz default now()
      );`)
    console.log('db: postgres')
  } else {
    file = path.resolve(process.env.DATA_FILE || 'data/db.json')
    fs.mkdirSync(path.dirname(file), { recursive: true })
    if (fs.existsSync(file)) mem = JSON.parse(fs.readFileSync(file, 'utf8'))
    console.log('db: file', file)
  }
}

const flush = () => file && fs.writeFileSync(file, JSON.stringify(mem))

export async function saveMeta(m) {
  if (pool) {
    await pool.query(
      `insert into meta (id,name,symbol,description,twitter,telegram,website,image,mime,creator) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [m.id, m.name, m.symbol, m.description, m.twitter, m.telegram, m.website, m.image, m.mime, m.creator])
  } else {
    mem.meta[m.id] = { ...m, image: m.image ? m.image.toString('base64') : null }
    flush()
  }
}

export async function getMeta(id) {
  if (pool) {
    const r = await pool.query('select * from meta where id=$1', [id])
    return r.rows[0] || null
  }
  const m = mem.meta[id]
  return m ? { ...m, image: m.image ? Buffer.from(m.image, 'base64') : null } : null
}

export async function saveCoin(c) {
  if (pool) {
    await pool.query(
      `insert into coins (mint,pool_id,meta_id,creator,name,symbol,signature) values ($1,$2,$3,$4,$5,$6,$7) on conflict (mint) do nothing`,
      [c.mint, c.poolId, c.metaId, c.creator, c.name, c.symbol, c.signature])
  } else {
    mem.coins[c.mint] ||= { ...c, createdAt: new Date().toISOString() }
    flush()
  }
}

export async function listCoins() {
  if (pool) {
    const r = await pool.query('select mint, pool_id as "poolId", meta_id as "metaId", creator, name, symbol, signature, created_at as "createdAt" from coins order by created_at desc limit 500')
    return r.rows
  }
  return Object.values(mem.coins).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
