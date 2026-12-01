import { Skeleton } from "../../components/loading-ui";
import { LoadingLines, LoadingList, LoadingRegion, LoadingTable } from "../../components/content-loading";
import css from "./inventory.module.css";

export function InventoryOverviewLoading() {
  const panels = [
    { title: "Low-stock alerts", avatar: true },
    { title: "Stock by category", avatar: false },
    { title: "Stock by branch", avatar: false },
    { title: "Recent movements", avatar: false },
  ];

  return <LoadingRegion label="Loading inventory overview"><div className={css.metrics} aria-hidden="true">{["Catalog items", "On-hand units", "Available units", "Low stock", "Out of stock", "Registered assets"].map(label => <article className={css.metric} key={label}><Skeleton className="loading-icon" /><span className={css.metricLabel}>{label}</span><Skeleton className="loading-card-value" /><LoadingLines lines={1} /></article>)}</div><div className={css.overviewGrid}>{panels.map(({ title, avatar }) => <section className={css.panel} key={title}><div className={css.panelHeader}><h3>{title}</h3></div><LoadingList label={`Loading ${title.toLowerCase()}`} items={3} avatar={avatar} /></section>)}</div></LoadingRegion>;
}
export function InventoryItemsLoading() {
  return <LoadingTable label="Loading inventory items" headers={["Item", "Category", "Type", "Branch stock", "Available", "Reorder at", "Status", "Actions"]} className={css.table} wrapClassName={css.tableScroll} />;
}
