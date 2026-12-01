import { LoadingRegion } from "../components/content-loading";
import { Skeleton } from "../components/loading-ui";
import theme from "../components/ui/workspace-theme.module.css";
import company from "./workspace.module.css";
import modules from "./system-modules-workspace.module.css";
import css from "./organization-loading.module.css";

function Heading({ title }: { title: string }) {
  return <div className={css.heading} aria-hidden="true"><span className={css.eyebrow}>ORGANIZATION</span><h1>{title}</h1><Skeleton className={css.description} /></div>;
}

export function CompaniesLoading() {
  return <LoadingRegion label="Loading companies" className={`${theme.scope} ${company.page}`}>
    <div className={company.header}><Heading title="Companies" /><Skeleton className={css.action} /></div>
    <div className={company.layout} aria-hidden="true">
      <div className={company.directory}><div className={company.directoryTop}><Skeleton className={css.rowTitle} /></div><div className={company.filters}><Skeleton className={css.input} /><Skeleton className={css.input} /></div>
        {Array.from({ length: 4 }, (_, index) => <div className={company.loadingCompany} key={index}><Skeleton className={css.rowTitle} /><Skeleton className={css.rowSub} /></div>)}
      </div>
      <div className={company.detail}><div className={company.workspace}><div className={css.hero}><Skeleton className={css.heroIcon} /><div><Skeleton className={css.title} /><Skeleton className={css.rowSub} /></div></div><div className={css.tabs}>{Array.from({ length: 4 }, (_, index) => <Skeleton className={css.tab} key={index} />)}</div><div className={css.body}><div className={company.metrics}>{Array.from({ length: 3 }, (_, index) => <Skeleton className={css.metric} key={index} />)}</div><Skeleton className={css.description} /><Skeleton className={css.description} /></div></div>
      </div>
    </div>
  </LoadingRegion>;
}

export function SystemModulesLoading() {
  return <LoadingRegion label="Loading system modules" className={`${theme.scope} ${modules.page}`}>
    <div className={modules.header}><Heading title="System modules" /></div>
    <div className={modules.summary} aria-hidden="true">{Array.from({ length: 3 }, (_, index) => <Skeleton className={css.summaryCard} key={index} />)}</div>
    <div className={modules.content} aria-hidden="true"><div className={modules.contentTop}><Skeleton className={css.rowTitle} /><Skeleton className={css.action} /></div><div className={modules.filters}><Skeleton className={css.input} /><Skeleton className={css.input} /></div><div className={css.tabs}>{Array.from({ length: 5 }, (_, index) => <Skeleton className={css.pill} key={index} />)}</div><div className={modules.list}>{Array.from({ length: 6 }, (_, index) => <div className={modules.loadingRow} key={index}><Skeleton className={css.rowTitle} /><Skeleton className={css.rowSub} /></div>)}</div></div>
  </LoadingRegion>;
}
