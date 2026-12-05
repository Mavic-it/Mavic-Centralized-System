import { LoadingRegion } from "../components/content-loading";
import { Skeleton } from "../components/loading-ui";
import theme from "../components/ui/workspace-theme.module.css";
import company from "./workspace.module.css";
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
