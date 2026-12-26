/** An error that is safe to show. `code` is stable; the UI translates it. */
export class MarketError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export function fail(status: number, code: string, message: string, extra?: Record<string, unknown>): never {
  throw new MarketError(status, code, message, extra);
}
