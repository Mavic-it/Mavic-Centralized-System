import AuthorizedWorkspacePage from "../../components/authorized-workspace-page";
import CompaniesWorkspace from "../../companies/workspace";

export default function CompaniesPage() {
  return <AuthorizedWorkspacePage access="companies" returnPath="/companies" roles={["SUPER_ADMIN"]}><CompaniesWorkspace /></AuthorizedWorkspacePage>;
}
