// v1.33.2: the real memory of the process, in one short log line.
// No secrets, no member data: only memory, version and the command count.

import { VERSION } from '../ui/theme.js';
import { log } from '../logger.js';

export const MEMORY_LOG_MS = 6 * 60 * 60 * 1000;
export const MEMORY_LOG_INTERACTIONS = 100;

function mb(bytes) {
  return (Number(bytes ?? 0) / (1024 * 1024)).toFixed(2);
}

// One line: mem rss=<MB> heapUsed=<MB> version=<version> commands=<count>
export function memoryLine({ version = VERSION, commands = 0, memory = process.memoryUsage() } = {}) {
  const rss = mb(memory?.rss);
  const heapUsed = mb(memory?.heapUsed);
  return `mem rss=${rss} heapUsed=${heapUsed} version=${version} commands=${Number(commands) || 0}`;
}

export function logMemory({ version = VERSION, commands = 0, memory = process.memoryUsage(), say = log } = {}) {
  const line = memoryLine({ version, commands, memory });
  say(line);
  return line;
}

// Startup: one line now, then the same line every six hours.
export function startMemoryLog({
  version = VERSION,
  commands = 0,
  memory = () => process.memoryUsage(),
  say = log,
  everyMs = MEMORY_LOG_MS,
  setIntervalFn = setInterval,
} = {}) {
  const sample = () => logMemory({ version, commands, memory: typeof memory === 'function' ? memory() : memory, say });
  sample();
  const timer = setIntervalFn(sample, everyMs);
  timer?.unref?.();
  return { timer, sample, everyMs };
}

// One more line after a set number of simulated interactions, so the test run
// gives a second number to compare with the startup line.
export async function logAfterInteractions(interact, { count = MEMORY_LOG_INTERACTIONS, ...options } = {}) {
  for (let index = 0; index < count; index += 1) await interact(index);
  return logMemory(options);
}
