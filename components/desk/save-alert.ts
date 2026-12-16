/*
The alert sheet's simulated save keeps the optimistic rule visible during a short delay.
Each fork owns its timer. Cancellation clears it before either outcome can reach the sheet.
*/

export { saveAlert };

import { failure } from "@lib/error";
import { Future } from "@lib/future";
import type { AlertRule, AlertSaveFailure } from "@domain/alerts";

const SAVE_DELAY_MS = 450;

const saveAlert = (
  rule: AlertRule,
  { fail }: { fail: boolean },
): Future<AlertSaveFailure, AlertRule> =>
  Future.create((reject, resolve) => {
    const timer = setTimeout(() => {
      if (fail) reject(failure("unavailable"));
      else resolve(rule);
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  });
