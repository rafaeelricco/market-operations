/*
The alert sheet owns one cancellable save at a time.
Retry keeps the original rule but starts a fresh attempt. Only the active attempt may notify the Desk.
A closed sheet also rejects new starts from form validation that finished after unmount.
*/

export { useAlertSave };

import { useEffect, useReducer, useRef, useState } from "react";
import { submitStep, type AlertRule } from "@domain/alerts";
import { saveAlert } from "@desk/save-alert";
import type { Cancel } from "@lib/future";

type ActiveSave = { cancel?: Cancel };

function useAlertSave(failSaves: boolean, onSaved: (rule: AlertRule) => void) {
  const [submit, dispatch] = useReducer(submitStep, { status: "idle" });
  const [simulateFailure, setSimulateFailure] = useState(failSaves);
  const sequence = useRef(0);
  const slot = useRef<"closed" | "idle" | ActiveSave>("closed");

  useEffect(() => {
    slot.current = "idle";
    return () => {
      const save = slot.current;
      slot.current = "closed";
      if (typeof save === "object") save.cancel?.();
    };
  }, []);

  function startAlertSave(rule: AlertRule) {
    if (slot.current !== "idle") return;
    const attempt = ++sequence.current;
    const save: ActiveSave = {};
    slot.current = save;
    dispatch({ type: "submit", attempt, rule });
    save.cancel = saveAlert(rule, { fail: simulateFailure }).fork(
      (failure) => {
        if (slot.current !== save) return;
        slot.current = "idle";
        setSimulateFailure(false);
        dispatch({ type: "failed", attempt, failure });
      },
      (savedRule) => {
        if (slot.current !== save) return;
        slot.current = "idle";
        dispatch({ type: "succeeded", attempt });
        onSaved(savedRule);
      },
    );
  }

  function dismissSavedNotice(id: string) {
    if (submit.status === "saved" && submit.rule.id === id)
      dispatch({ type: "reset" });
  }

  return {
    submit,
    simulateFailure,
    setSimulateFailure,
    startAlertSave,
    dismissSavedNotice,
  };
}
