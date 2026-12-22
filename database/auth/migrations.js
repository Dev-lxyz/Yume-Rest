import db from './db.js'

const migrations = [
  {
    version: 1,
    name: 'create_users',
    sql: `
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL COLLATE NOCASE UNIQUE,
        password TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_users_username
      ON users(username);
    `
  },
  {
    version: 2,
    name: 'create_sessions',
    sql: `
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        last_used_at INTEGER,
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user
      ON sessions(user_id);
    `
  },
  {
    version: 3,
    name: 'create_api_keys',
    sql: `
      CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        key_hash TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        personality TEXT NOT NULL DEFAULT 'default',
        permissions TEXT NOT NULL DEFAULT '[]',
        active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        last_used_at INTEGER,
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_api_keys_user
      ON api_keys(user_id);
    `
  },
  {
    version: 4,
    name: 'create_password_resets',
    sql: `
      CREATE TABLE IF NOT EXISTS password_resets (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at INTEGER NOT NULL,
        used INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_password_resets_user
      ON password_resets(user_id);
    `
  }
]

db.exec(`
  CREATE TABLE IF NOT EXISTS migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    executed_at INTEGER NOT NULL
  )
`)

const getMigration = db.prepare(
  'SELECT version FROM migrations WHERE version = ?'
)

const saveMigration = db.prepare(`
  INSERT INTO migrations (version, name, executed_at)
  VALUES (?, ?, ?)
`)

export function runMigrations() {
  const execute = db.transaction(() => {
    for (const migration of migrations) {
      if (getMigration.get(migration.version)) continue

      db.exec(migration.sql)

      saveMigration.run(
        migration.version,
        migration.name,
        Date.now()
      )
    }
  })

  execute()

  return {
    status: true,
    migrations: db.prepare(
      'SELECT * FROM migrations ORDER BY version'
    ).all()
  }
}
