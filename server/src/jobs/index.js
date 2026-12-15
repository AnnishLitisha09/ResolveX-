import { env } from '../config/env.js';

const activeTimers = [];

/**
 * Registers background jobs (e.g., SLA breach monitoring, periodic digests).
 * Job handlers will be attached here as domain workflows are added.
 */
export function startBackgroundJobs() {
  if (env.NODE_ENV !== 'test') {
    console.info('[Jobs] Background job runner initialized (0 active jobs)');
  }
}

export function stopBackgroundJobs() {
  while (activeTimers.length > 0) {
    const timer = activeTimers.pop();
    clearInterval(timer);
  }
}
