import AuthorizedWorkspacePage from "../../../components/authorized-workspace-page";
import SystemModulesWorkspace from "../../../companies/system-modules-workspace";

export default function SystemModulesPage() {
  return <AuthorizedWorkspacePage access="system-modules" returnPath="/system/modules" roles={["SUPER_ADMIN"]}>
    <SystemModulesWorkspace />
  </AuthorizedWorkspacePage>;
}
