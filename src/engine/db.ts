/** The few database calls the engine needs. Backed by Durable Object SQLite in production and node:sqlite in tests. */
export type Value = string | number | null | ArrayBuffer | Uint8Array;

export interface Db {
  all<T = Record<string, any>>(sql: string, ...params: Value[]): T[];
  get<T = Record<string, any>>(sql: string, ...params: Value[]): T | undefined;
  run(sql: string, ...params: Value[]): void;
  tx<T>(fn: () => T): T;
}

export function durableDb(storage: DurableObjectStorage): Db {
  const { sql } = storage;
  return {
    all: (q, ...p) => sql.exec(q, ...(p as any[])).toArray() as any,
    get: (q, ...p) => sql.exec(q, ...(p as any[])).toArray()[0] as any,
    run: (q, ...p) => void sql.exec(q, ...(p as any[])),
    tx: (fn) => storage.transactionSync(fn),
  };
}
