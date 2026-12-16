import { env } from '../config/env.js';
import { ensureDefaultSlaPolicies, runSlaEscalationCheck } from '../services/sla.service.js';

const activeTimers = [];
let slaCheckInFlight = false;

/**
 * Registers scheduled backend jobs:
 * - Periodic UTC SLA threshold evaluation (75% warning, 100% overdue, 125% escalation).
 */
export function startBackgroundJobs() {
  if (env.NODE_ENV === 'test') {
    return;
  }

  ensureDefaultSlaPolicies().catch((err) => {
    console.error('[Jobs] Failed to seed default SLA policies:', err.message);
  });

  const executeSlaCheck = async () => {
    if (slaCheckInFlight) return;
    slaCheckInFlight = true;
    try {
      const result = await runSlaEscalationCheck({ triggeredBy: 'scheduler' });
      if (
        result.warningsTriggered > 0 ||
        result.overdueMarked > 0 ||
        result.escalationsTriggered > 0
      ) {
        console.info(
          `[Jobs] SLA check complete: warnings=${result.warningsTriggered}, overdue=${result.overdueMarked}, escalated=${result.escalationsTriggered}`
        );
      }
    } catch (err) {
      console.error('[Jobs] Scheduled SLA escalation check failed:', err.message);
    } finally {
      slaCheckInFlight = false;
    }
  };

  const timer = setInterval(executeSlaCheck, env.SLA_CHECK_INTERVAL_MS);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  activeTimers.push(timer);

  console.info(
    `[Jobs] Background job runner initialized (SLA monitor every ${env.SLA_CHECK_INTERVAL_MS}ms)`
  );
}

export function stopBackgroundJobs() {
  while (activeTimers.length > 0) {
    const timer = activeTimers.pop();
    clearInterval(timer);
  }
}
