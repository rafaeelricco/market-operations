/*
The alert sheet's simulated save settles on the next microtask.
An unavailable save rejects the rule. Cancellation suppresses both outcomes.
*/

export { saveAlert };

import { failure } from "@lib/error";
import { Future } from "@lib/future";
import type { AlertRule, AlertSaveFailure } from "@domain/alerts";

const saveAlert = (
  rule: AlertRule,
  options: { fail: boolean },
): Future<AlertSaveFailure, AlertRule> =>
  Future.create((reject, resolve) => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (options.fail) reject(failure("unavailable"));
      else resolve(rule);
    });
    return () => {
      cancelled = true;
    };
  });
