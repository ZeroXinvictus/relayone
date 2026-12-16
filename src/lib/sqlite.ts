export type SqliteStatement = {
  get: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
  run: (...params: unknown[]) => { changes: number; lastInsertRowid: number | bigint };
};

export type SqliteDb = {
  pragma: (statement: string) => unknown;
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
  transaction: <T extends (...args: unknown[]) => unknown>(fn: T) => T;
  close: () => void;
};

type NodeSqliteModule = {
  DatabaseSync: new (filePath: string) => {
    exec: (sql: string) => void;
    prepare: (sql: string) => SqliteStatement;
    close: () => void;
  };
};

function openWithNodeSqlite(filePath: string): SqliteDb {
  const req = eval("require") as (id: string) => unknown;
  const mod = req("node:sqlite") as NodeSqliteModule;
  const raw = new mod.DatabaseSync(filePath);
  const db: SqliteDb = {
    pragma: (statement: string) => {
      raw.exec(`PRAGMA ${statement}`);
      return null;
    },
    exec: (sql: string) => {
      raw.exec(sql);
    },
    prepare: (sql: string) => {
      const stmt = raw.prepare(sql);
      return {
        get: (...params: unknown[]) => stmt.get(...params),
        all: (...params: unknown[]) => stmt.all(...params),
        run: (...params: unknown[]) => {
          const r = stmt.run(...params);
          return { changes: Number(r.changes), lastInsertRowid: r.lastInsertRowid };
        }
      };
    },
    transaction: <T extends (...args: unknown[]) => unknown>(fn: T): T => {
      const wrapped = ((...args: unknown[]) => {
        raw.exec("BEGIN");
        try {
          const result = fn(...args);
          raw.exec("COMMIT");
          return result;
        } catch (err) {
          try {
            raw.exec("ROLLBACK");
          } catch {
            return resultOrThrow(err);
          }
          throw err;
        }
      }) as T;
      return wrapped;
    },
    close: () => {
      raw.close();
    }
  };
  return db;
}

function resultOrThrow(err: unknown): never {
  throw err;
}

export function openSqliteDatabase(filePath: string): SqliteDb {
  const req = eval("require") as (id: string) => unknown;
  try {
    const BetterSqlite = req("better-sqlite3") as new (p: string) => SqliteDb;
    return new BetterSqlite(filePath);
  } catch {
    return openWithNodeSqlite(filePath);
  }
}
