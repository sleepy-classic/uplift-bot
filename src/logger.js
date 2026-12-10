// Small console logger. No dependency, no log files.

const stamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

export function log(...args) {
  console.log(`[${stamp()}]`, ...args);
}

export function logWarn(...args) {
  console.warn(`[${stamp()}] !`, ...args);
}

export function logError(where, error) {
  const detail = error?.stack ?? error?.message ?? String(error);
  console.error(`[${stamp()}] x ${where}:`, detail);
}
