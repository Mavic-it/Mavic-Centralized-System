"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEventHandler,
} from "react";

export function formDataSignature(formData: FormData): string {
  return JSON.stringify(
    Array.from(formData.entries(), ([name, value]) => [
      name,
      typeof value === "string"
        ? value
        : [value.name, value.size, value.type, value.lastModified],
    ]),
  );
}

export function useFormDirtyState(
  formId: string,
  active: boolean,
  resetKey: number = 0,
): {
  isDirty: boolean;
  onChange: ChangeEventHandler<HTMLFormElement>;
} {
  const baseline = useRef<string | null>(null);
  const activeKey = JSON.stringify([formId, active, resetKey]);
  const [dirtyState, setDirtyState] = useState({
    key: activeKey,
    isDirty: false,
  });

  useEffect(() => {
    if (!active) {
      baseline.current = null;
      return;
    }

    const form = document.getElementById(formId);
    if (!(form instanceof HTMLFormElement)) {
      baseline.current = null;
      return;
    }

    baseline.current = formDataSignature(new FormData(form));
  }, [active, formId, resetKey]);

  const onChange: ChangeEventHandler<HTMLFormElement> = useCallback(
    (event) => {
      if (baseline.current === null) return;
      setDirtyState({
        key: activeKey,
        isDirty:
          formDataSignature(new FormData(event.currentTarget)) !==
          baseline.current,
      });
    },
    [activeKey],
  );

  return {
    isDirty: active && dirtyState.key === activeKey && dirtyState.isDirty,
    onChange,
  };
}
