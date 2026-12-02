/** Minimal structured logger. Never log secrets or full API keys (spec 16.1). */
export const logger = {
  info(message: string, ...args: unknown[]): void {
    console.info(`[app] ${message}`, ...args)
  },
  warn(message: string, ...args: unknown[]): void {
    console.warn(`[app] ${message}`, ...args)
  },
  error(message: string, ...args: unknown[]): void {
    console.error(`[app] ${message}`, ...args)
  },
}
