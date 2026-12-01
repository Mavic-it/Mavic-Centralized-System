"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { notifyError, notifySuccess } from "../lib/notifications";
import { companyApi, type CompanyModule } from "./company-api";
import styles from "./branch-module-settings.module.css";

type BranchModuleSettingsProps = {
  companyId: string;
  branchId: string;
  branchName: string;
};

type ModuleImpact = {
  openRecords: number;
  canDisable: boolean;
  message: string;
  affectedModules: Array<{ key: string; label: string }>;
};

const stateLabel = (state: string) =>
  state.toLowerCase().replaceAll("_", " ");

export function BranchModuleSettings({
  companyId,
  branchId,
  branchName,
}: BranchModuleSettingsProps) {
  const queryClient = useQueryClient();
  const queryKey = ["companies", companyId, "modules", branchId];
  const modules = useQuery({
    queryKey,
    queryFn: () =>
      companyApi<CompanyModule[]>(
        `/${encodeURIComponent(companyId)}/modules?branchId=${encodeURIComponent(branchId)}`,
      ),
  });
  const configure = useMutation({
    mutationFn: ({
      module,
      state,
    }: {
      module: CompanyModule;
      state: string;
    }) =>
      companyApi(`/branches/${encodeURIComponent(branchId)}/modules/${encodeURIComponent(module.key)}`, {
        method: "PATCH",
        body: JSON.stringify({
          state,
          expectedVersion: module.branchVersion ?? 0,
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
      notifySuccess("Branch module setting updated.");
    },
    onError: (error: Error) => {
      void queryClient.invalidateQueries({ queryKey });
      notifyError(error.message);
    },
  });

  const changeModule = async (module: CompanyModule, state: string) => {
    if (state === "DISABLED") {
      try {
        const impact = await companyApi<ModuleImpact>(
          `/${encodeURIComponent(companyId)}/modules/${encodeURIComponent(module.key)}/impact?branchId=${encodeURIComponent(branchId)}`,
        );
        if (!impact.canDisable) {
          notifyError(`${impact.message} ${impact.openRecords} open records remain.`);
          return;
        }
        if (
          impact.affectedModules.length &&
          !window.confirm(
            `This also makes ${impact.affectedModules.map((item) => item.label).join(", ")} unavailable. Continue?`,
          )
        ) {
          return;
        }
      } catch (error) {
        notifyError(
          error instanceof Error ? error.message : "Module impact could not be checked.",
        );
        return;
      }

      if (
        !window.confirm(
          `Disable ${module.label} for ${branchName}? Historical data will remain stored, but users will lose access.`,
        )
      ) {
        return;
      }
    }

    configure.mutate({ module, state });
  };

  return (
    <section className={styles.panel} aria-labelledby="branch-modules-title">
      <header className={styles.header}>
        <div>
          <h2 id="branch-modules-title">Module configuration</h2>
          <p>Choose which available features this branch can use.</p>
        </div>
        {modules.data && (
          <span className={styles.count}>
            {modules.data.filter((module) => module.effectiveState !== "DISABLED").length}{" "}
            enabled
          </span>
        )}
      </header>

      {modules.isPending ? (
        <p className={styles.message} role="status">
          Loading branch modules…
        </p>
      ) : modules.isError ? (
        <div className={styles.error} role="alert">
          <p>Branch module settings could not be loaded.</p>
          <button type="button" onClick={() => void modules.refetch()}>
            <RefreshCw size={15} aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : modules.data?.filter((module) => module.configurable).length ? (
        <div className={styles.list}>
          {modules.data
            .filter((module) => module.configurable)
            .map((module) => (
              <div className={styles.row} key={module.key}>
                <div className={styles.identity}>
                  <strong>{module.label}</strong>
                  <span>
                    {module.category.toLowerCase()} · Effective:{" "}
                    {stateLabel(module.effectiveState)}
                    {module.branchState
                      ? ` · Branch override: ${stateLabel(module.branchState)}`
                      : " · Inheriting company default"}
                  </span>
                </div>
                <label className={styles.control}>
                  <span className={styles.visuallyHidden}>
                    {module.label} branch setting
                  </span>
                  <select
                    value={module.branchState ?? "INHERIT"}
                    disabled={configure.isPending || !module.available}
                    onChange={(event) =>
                      void changeModule(module, event.currentTarget.value)
                    }
                  >
                    <option value="INHERIT">Inherit company</option>
                    <option value="ENABLED">Enabled</option>
                    <option value="READ_ONLY">Read only</option>
                    <option value="WIND_DOWN">Wind down</option>
                    <option value="DISABLED">Disabled</option>
                  </select>
                </label>
              </div>
            ))}
        </div>
      ) : (
        <p className={styles.message}>No configurable modules are registered.</p>
      )}
      <p className={styles.note}>
        Inherited branches follow the company default. User permissions remain
        separate from module availability.
      </p>
    </section>
  );
}
