import { useState } from "react";
import { useParams } from "react-router-dom";
import { formatMoney, titleCase } from "../../../lib/format";
import { StatCard, Panel, PanelEmpty } from "./dashboard";
import RevenueChart from "../../../components/admin/revenue_chart";
import { ErrorCard, Segmented } from "../../../components/admin/table";
import { Skeleton } from "../../../components/loader/loader";
import { useStoreData } from "../store_cache";

const RANGES = [
    { value: 7, label: '7 days' },
    { value: 30, label: '30 days' },
    { value: 90, label: '90 days' },
];

export default function Reports() {
    const { storeName } = useParams();
    const [days, setDays] = useState(30);
    const { data: report, loading, error, reload } = useStoreData(`admin_store/${storeName}/reports?days=${days}`);

    if (error) return <ErrorCard message={error} onRetry={reload} />;

    const top = report?.top_products ?? [];
    const topMax = top[0]?.revenue || 1;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-ink-soft">Sales from your store over the last {days} days.</p>
                <Segmented label="Date range" options={RANGES} value={days} onChange={setDays} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard title="Revenue" figure={loading ? '…' : formatMoney(report?.revenue)} note={`last ${days} days, after refunds`} icon={<ChartIcon />} />
                <StatCard title="Orders" figure={loading ? '…' : (report?.orders ?? 0).toLocaleString()} note={`${report?.units ?? 0} units sold`} icon={<ChartIcon />} />
                <StatCard title="Average order" figure={loading ? '…' : formatMoney(report?.average_order)} note="your items only" icon={<ChartIcon />} />
                <StatCard title="Customers" figure={loading ? '…' : (report?.customers ?? 0).toLocaleString()} note="bought in this period" icon={<ChartIcon />} />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
                <Panel title="Daily revenue" subtitle="Hover a day for details">
                    {loading ? (
                        <Skeleton className="h-[244px]" />
                    ) : report?.orders ? (
                        <RevenueChart daily={report.daily} />
                    ) : (
                        <PanelEmpty text={`No sales in the last ${days} days.`} />
                    )}
                </Panel>

                <Panel title="Best sellers" subtitle="By revenue in this period">
                    {loading ? (
                        <div className="space-y-4">
                            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10" />)}
                        </div>
                    ) : top.length === 0 ? (
                        <PanelEmpty text="Your best-selling products will show up here." />
                    ) : (
                        <ol className="space-y-4">
                            {top.map((p, i) => (
                                <li key={p.name}>
                                    <div className="flex items-baseline justify-between gap-3">
                                        <span className="truncate text-sm font-medium" title={titleCase(p.name)}>
                                            <span className="mr-2 text-xs font-bold text-ink-faint">{i + 1}</span>
                                            {titleCase(p.name)}
                                        </span>
                                        <span className="shrink-0 text-sm font-bold tabular-nums">{formatMoney(p.revenue)}</span>
                                    </div>
                                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-100">
                                        <div
                                            className="h-full rounded-full bg-brand-600"
                                            style={{ width: `${Math.max(3, (p.revenue / topMax) * 100)}%` }}
                                        />
                                    </div>
                                    <p className="mt-1 text-[11px] text-ink-faint">{p.units} {p.units === 1 ? 'unit' : 'units'} sold</p>
                                </li>
                            ))}
                        </ol>
                    )}
                </Panel>
            </div>
        </div>
    )
}

function ChartIcon() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-[18px]">
            <path d="M4 17.5 9 12l3.5 3.5L20 7" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M15.5 7H20v4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    )
}
