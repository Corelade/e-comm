import { Link, useParams } from "react-router-dom";
import { formatDate, formatMoney, formatPrice, itemSummary, titleCase } from "../../../lib/format";
import StoreAssistant from "../../../components/admin/store_assistant";
import RevenueChart from "../../../components/admin/revenue_chart";
import { Skeleton } from "../../../components/loader/loader";
import { useStoreData } from "../store_cache";

export default function Dashboard({ products = [] }) {
    const { storeName } = useParams();
    const live = products.filter((p) => !p.deleted);
    const { data: report, loading: reportLoading } = useStoreData(`admin_store/${storeName}/reports?days=14`);
    const { data: orders, loading: ordersLoading } = useStoreData(`admin_store/${storeName}/orders?page_size=5`);
    const recent = orders?.results ?? [];
    const processing = orders?.summary?.processing ?? 0;

    const units = live.reduce((sum, p) => sum + (Number(p.quantity) || 0), 0);
    const value = live.reduce(
        (sum, p) => sum + (Number(p.price) || 0) * (Number(p.quantity) || 0),
        0
    );
    const outOfStock = live.filter((p) => (Number(p.quantity) || 0) <= 0);
    const lowStock = live
        .filter((p) => { const q = Number(p.quantity) || 0; return q > 0 && q <= 5 })
        .sort((a, b) => a.quantity - b.quantity);

    const topByValue = [...live]
        .map((p) => ({ ...p, value: (Number(p.price) || 0) * (Number(p.quantity) || 0) }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6);

    const maxValue = topByValue[0]?.value || 1;

    return (
        <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    title="Products listed"
                    figure={live.length.toLocaleString()}
                    note={outOfStock.length ? `${outOfStock.length} out of stock` : 'All in stock'}
                    tone={outOfStock.length ? 'warn' : 'good'}
                    icon={
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-[18px]">
                            <path d="M20.25 7.5 12 3 3.75 7.5m16.5 0L12 12m8.25-4.5v9L12 21m0-9L3.75 7.5M12 12v9M3.75 7.5v9L12 21" strokeLinejoin="round" />
                        </svg>
                    }
                />
                <StatCard
                    title="Units in stock"
                    figure={units.toLocaleString()}
                    note={`across ${live.length} ${live.length === 1 ? 'product' : 'products'}`}
                    icon={
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-[18px]">
                            <path d="M4 7.5 12 4l8 3.5v9L12 20l-8-3.5v-9Z" strokeLinejoin="round" />
                            <path d="M4 7.5 12 11m0 0 8-3.5M12 11v9" strokeLinejoin="round" />
                        </svg>
                    }
                />
                <StatCard
                    title="Inventory value"
                    figure={formatPrice(value)}
                    note="price × quantity on hand"
                    icon={
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-[18px]">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M12 6v12M9.2 15.2c1.2 1 4.3 1.2 5.3-.2.9-1.3-.5-2.3-2.5-2.5-2-.2-3.2-1-2.6-2.4.6-1.3 3.7-1.5 5-.4" strokeLinecap="round" />
                        </svg>
                    }
                />
                <StatCard
                    title="Revenue"
                    figure={reportLoading ? '…' : formatMoney(report?.revenue)}
                    note={report ? `${report.orders} ${report.orders === 1 ? 'order' : 'orders'} in the last 14 days` : ''}
                    tone={report?.orders ? 'good' : 'muted'}
                    icon={
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-[18px]">
                            <path d="M4 17.5 9 12l3.5 3.5L20 7" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M15.5 7H20v4.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    }
                />
            </div>

            <StoreAssistant />

            <Panel
                title="Revenue, last 14 days"
                subtitle="Hover a day for details"
                action={<PanelLink to={`/mystore_admin/${storeName}/reports`}>Reports</PanelLink>}
            >
                {reportLoading ? (
                    <Skeleton className="h-[204px]" />
                ) : report?.orders ? (
                    <RevenueChart daily={report.daily} height={180} />
                ) : (
                    <PanelEmpty text="No sales in the last 14 days. Revenue will chart here as orders come in." />
                )}
            </Panel>

            <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
                <Panel
                    title="Inventory value by product"
                    subtitle="Your highest-value stock right now"
                    action={<PanelLink to={`/mystore_admin/${storeName}/products`}>All products</PanelLink>}
                >
                    {topByValue.length === 0 ? (
                        <PanelEmpty
                            text="Nothing listed yet. Add your first product to see it here."
                            to={`/mystore_admin/${storeName}/products`}
                            cta="Add a product"
                        />
                    ) : (
                        <ul className="space-y-4">
                            {topByValue.map((p) => (
                                <li key={p.id}>
                                    <div className="flex items-baseline justify-between gap-3">
                                        <span className="truncate text-sm font-medium" title={titleCase(p.name)}>
                                            {titleCase(p.name)}
                                        </span>
                                        <span className="shrink-0 text-sm font-bold tabular-nums">
                                            {formatPrice(p.value)}
                                        </span>
                                    </div>
                                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-100">
                                        <div
                                            className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-700"
                                            style={{ width: `${Math.max(3, (p.value / maxValue) * 100)}%` }}
                                        />
                                    </div>
                                    <p className="mt-1 text-[11px] text-ink-faint">
                                        {formatPrice(p.price)} × {p.quantity} in stock
                                    </p>
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>

                <div className="space-y-6">
                    <Panel title="Needs attention" subtitle="Low or empty stock">
                        {outOfStock.length === 0 && lowStock.length === 0 ? (
                            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="size-4 shrink-0">
                                    <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                                Everything is well stocked.
                            </div>
                        ) : (
                            <ul className="divide-y divide-line">
                                {[...outOfStock, ...lowStock].slice(0, 6).map((p) => {
                                    const empty = (Number(p.quantity) || 0) <= 0;
                                    return (
                                        <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                                            <span className="truncate text-sm font-medium" title={titleCase(p.name)}>
                                                {titleCase(p.name)}
                                            </span>
                                            <Badge tone={empty ? 'danger' : 'warn'}>
                                                {empty ? 'Out of stock' : `${p.quantity} left`}
                                            </Badge>
                                        </li>
                                    )
                                })}
                            </ul>
                        )}
                    </Panel>

                    <Panel
                        title="Recent orders"
                        subtitle={processing ? `${processing} waiting to be processed` : 'Latest orders for your products'}
                        action={recent.length > 0 && <PanelLink to={`/mystore_admin/${storeName}/orders`}>All orders</PanelLink>}
                    >
                        {ordersLoading ? (
                            <div className="space-y-3">
                                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-10" />)}
                            </div>
                        ) : recent.length === 0 ? (
                            <PanelEmpty text="No orders have come through yet. They'll appear here as soon as a customer checks out." />
                        ) : (
                            <ul className="divide-y divide-line">
                                {recent.map((o) => (
                                    <li key={o.order_id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-medium" title={itemSummary(o.items)}>
                                                {itemSummary(o.items)}
                                            </p>
                                            <p className="text-[11px] text-ink-faint">
                                                {titleCase(o.customer)} · {formatDate(o.time_placed, true)}
                                            </p>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <p className="text-sm font-bold tabular-nums">{formatMoney(o.total)}</p>
                                            <Badge tone={o.status === 'Delivered' ? 'good' : o.status === 'Shipped' ? 'brand' : 'warn'}>
                                                {o.status}
                                            </Badge>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>
                </div>
            </div>
        </div>
    )
}

/* ---------------- building blocks ---------------- */

export function StatCard({ title, figure, note, icon, tone = 'default' }) {
    const noteTone = {
        default: 'text-ink-faint',
        good: 'text-emerald-600',
        warn: 'text-accent-600',
        muted: 'text-ink-faint',
    }[tone];

    return (
        <div className="card p-5 transition-shadow duration-300 hover:shadow-card">
            <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">{title}</p>
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                    {icon}
                </span>
            </div>
            <p className="mt-4 font-display text-3xl font-bold tracking-[-0.04em] tabular-nums">{figure}</p>
            {note && <p className={`mt-1 text-xs font-medium ${noteTone}`}>{note}</p>}
        </div>
    )
}

export function Panel({ title, subtitle, action, children, className = '' }) {
    return (
        <section className={`card p-5 sm:p-6 ${className}`}>
            <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                    <h2 className="text-sm font-bold">{title}</h2>
                    {subtitle && <p className="mt-0.5 text-xs text-ink-faint">{subtitle}</p>}
                </div>
                {action}
            </div>
            {children}
        </section>
    )
}

export function PanelLink({ to, children }) {
    return (
        <Link to={to} className="shrink-0 text-xs font-semibold text-brand-600 transition hover:text-brand-700">
            {children} →
        </Link>
    )
}

export function PanelEmpty({ text, to, cta }) {
    return (
        <div className="rounded-xl border border-dashed border-line bg-zinc-50/60 px-4 py-8 text-center">
            <p className="mx-auto max-w-xs text-sm leading-relaxed text-ink-soft">{text}</p>
            {to && cta && (
                <Link
                    to={to}
                    className="mt-4 inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition hover:bg-brand-700"
                >
                    {cta}
                </Link>
            )}
        </div>
    )
}

export function Badge({ tone = 'neutral', children }) {
    const tones = {
        neutral: 'bg-zinc-100 text-ink-soft',
        good: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
        warn: 'bg-accent-50 text-accent-600 ring-accent-100',
        danger: 'bg-red-50 text-red-600 ring-red-200',
        brand: 'bg-brand-50 text-brand-700 ring-brand-100',
    };
    return (
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ring-transparent ${tones[tone]}`}>
            {children}
        </span>
    )
}
