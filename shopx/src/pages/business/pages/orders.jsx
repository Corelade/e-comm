import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { api, errorMessage, useDebounced } from "../../../lib/api";
import { formatDate, formatMoney, itemSummary, titleCase } from "../../../lib/format";
import { StatCard } from "./dashboard";
import Button from "../../../components/buttons/button";
import Modal from "../../../components/admin/modal";
import {
    TableCard, Table, TableLoading, TableEmpty, ErrorCard, Segmented, rowClass, cellClass,
} from "../../../components/admin/table";
import { useStoreCache, useStoreData } from "../store_cache";

const ORDER_STATUSES = ['Processing', 'Shipped', 'Delivered'];

const PAGE_SIZE = 25;

const COLUMNS = [
    { label: 'Order' },
    { label: 'Customer' },
    { label: 'Items' },
    { label: 'Placed' },
    { label: 'Total', align: 'right' },
    { label: 'Status', align: 'right' },
];

export default function Orders({ query = '' }) {
    const { storeName } = useParams();
    const cache = useStoreCache();
    const [filter, setFilter] = useState('all');
    const [overrides, setOverrides] = useState({});
    const [saveError, setSaveError] = useState(null);
    const [openId, setOpenId] = useState(null);  // order_id shown in the detail popup

    // Filtering, search and paging run on the server. Changing a filter goes back to page 1.
    const search = useDebounced(query.trim());
    const filterKey = `${filter}|${search}`;
    const [paging, setPaging] = useState({ key: filterKey, page: 1 });
    const page = paging.key === filterKey ? paging.page : 1;
    const goTo = (p) => setPaging({ key: filterKey, page: p });

    const params = new URLSearchParams({ page, page_size: PAGE_SIZE });
    if (filter !== 'all') params.set('status', filter);
    if (search) params.set('q', search);
    const { data, loading, error, reload } = useStoreData(`admin_store/${storeName}/orders?${params}`);

    // Status changes are applied locally straight away and rolled back if the save fails.
    const rows = useMemo(
        () => (data?.results ?? []).map((o) => ({ ...o, status: overrides[o.order_id] ?? o.status })),
        [data, overrides]
    );
    // looked up from `rows` so a status change made in the popup shows there straight away
    const openOrder = rows.find((o) => o.order_id === openId) ?? null;
    const total = data?.count ?? 0;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

    // keep the stat cards in step with local status changes until the next fetch
    const summary = { ...(data?.summary ?? {}) };
    for (const o of data?.results ?? []) {
        const now = overrides[o.order_id];
        if (now && now !== o.status) {
            summary[o.status.toLowerCase()] -= 1;
            summary[now.toLowerCase()] += 1;
        }
    }
    const processing = summary.processing ?? 0;

    const changeStatus = async (order, status) => {
        setSaveError(null);
        setOverrides((o) => ({ ...o, [order.order_id]: status }));
        const result = await api(`admin_store/${storeName}/orders/${order.order_id}`, {
            method: 'PATCH',
            body: { status },
        });
        if (result.ok) {
            // cached order lists (other pages, filters, the dashboard) still have the old status:
            // fetch them again next time they are shown. This page keeps the change through `overrides`.
            cache.invalidate(`admin_store/${storeName}/orders`);
        } else {
            setOverrides((o) => ({ ...o, [order.order_id]: order.status }));
            setSaveError(errorMessage(result, `Could not update order ${order.order_id}.`));
        }
    };

    if (error) return <ErrorCard message={error} onRetry={reload} />;

    return (
        <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard title="Orders" figure={(summary.orders ?? 0).toLocaleString()} note="all time" icon={<BagIcon />} />
                <StatCard title="Revenue" figure={formatMoney(summary.revenue)} note="from your items" icon={<BagIcon />} />
                <StatCard
                    title="To process"
                    figure={processing.toLocaleString()}
                    note={processing ? 'waiting to ship' : 'all caught up'}
                    tone={processing ? 'warn' : 'good'}
                    icon={<BagIcon />}
                />
                <StatCard title="Delivered" figure={(summary.delivered ?? 0).toLocaleString()} note="" icon={<BagIcon />} />
            </div>

            <TableCard
                title="Orders"
                subtitle={loading ? 'Loading…' : `${total.toLocaleString()} ${total === 1 ? 'order' : 'orders'}`}
                action={
                    <Segmented
                        label="Filter by status"
                        value={filter}
                        onChange={setFilter}
                        options={[{ value: 'all', label: 'All' }, ...ORDER_STATUSES.map((s) => ({ value: s, label: s }))]}
                    />
                }
            >
                {saveError && (
                    <p className="border-b border-red-200 bg-red-50 px-5 py-2.5 text-xs font-medium text-red-700">{saveError}</p>
                )}

                {loading ? (
                    <TableLoading />
                ) : rows.length === 0 ? (
                    <TableEmpty
                        icon={<BagIcon />}
                        title={summary.orders ? 'No orders match' : 'No orders yet'}
                        text={summary.orders
                            ? 'Try a different filter or search term.'
                            : 'When a customer buys one of your products, the order shows up here.'}
                    />
                ) : (
                    <Table columns={COLUMNS} minWidth={760}>
                        {rows.map((o) => (
                            <tr
                                key={o.order_id}
                                className={`${rowClass} cursor-pointer`}
                                onClick={() => setOpenId(o.order_id)}
                                onKeyDown={(e) => {
                                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                                        e.preventDefault();
                                        setOpenId(o.order_id);
                                    }
                                }}
                                tabIndex={0}
                                aria-label={`View order ${o.order_id}`}
                            >
                                <td className={`${cellClass} font-mono text-xs font-semibold`}>{o.order_id}</td>
                                <td className={cellClass}>
                                    <p className="font-medium">{titleCase(o.customer)}</p>
                                    <p className="text-[11px] text-ink-faint">{o.email}</p>
                                </td>
                                <td className={`${cellClass} max-w-[220px]`}>
                                    <p className="truncate text-ink-soft" title={itemSummary(o.items)}>
                                        {itemSummary(o.items)}
                                    </p>
                                </td>
                                <td className={`${cellClass} whitespace-nowrap text-ink-soft`}>{formatDate(o.time_placed, true)}</td>
                                <td className={`${cellClass} text-right font-semibold tabular-nums`}>{formatMoney(o.total)}</td>
                                {/* changing the status here shouldn't also open the order */}
                                <td className={`${cellClass} text-right`} onClick={(e) => e.stopPropagation()}>
                                    <StatusSelect value={o.status} onChange={(s) => changeStatus(o, s)} />
                                </td>
                            </tr>
                        ))}
                    </Table>
                )}

                {pages > 1 && (
                    <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-xs text-ink-soft">
                        <span>
                            {((page - 1) * PAGE_SIZE + 1).toLocaleString()}–{Math.min(page * PAGE_SIZE, total).toLocaleString()} of {total.toLocaleString()}
                        </span>
                        <div className="flex items-center gap-2">
                            <Button text="Previous" variant="secondary" size="sm" block={false} disabled={page <= 1 || loading} onClick={() => goTo(page - 1)} />
                            <span className="tabular-nums">Page {page} of {pages}</span>
                            <Button text="Next" variant="secondary" size="sm" block={false} disabled={page >= pages || loading} onClick={() => goTo(page + 1)} />
                        </div>
                    </div>
                )}
            </TableCard>

            <Modal
                open={openOrder !== null}
                title={openOrder ? `Order ${openOrder.order_id}` : ''}
                subtitle={openOrder ? `Placed ${formatDate(openOrder.time_placed, true)}` : ''}
                onClose={() => setOpenId(null)}
            >
                {openOrder && (
                    <OrderDetail order={openOrder} onStatusChange={(s) => changeStatus(openOrder, s)} />
                )}
            </Modal>
        </div>
    )
}

function OrderDetail({ order, onStatusChange }) {
    const units = order.items.reduce((n, i) => n + i.quantity, 0);
    return (
        <div className="space-y-5 px-6 py-5">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
                <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Customer</dt>
                    <dd className="mt-1 font-medium">{titleCase(order.customer)}</dd>
                    <dd className="text-xs text-ink-soft break-all">{order.email}</dd>
                </div>
                <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Status</dt>
                    <dd className="mt-1">
                        <StatusSelect value={order.status} onChange={onStatusChange} />
                    </dd>
                </div>
                {order.discount_code && (
                    <div>
                        <dt className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Discount code</dt>
                        <dd className="mt-1 font-mono text-xs font-semibold">{order.discount_code}</dd>
                    </div>
                )}
            </dl>

            <div className="overflow-hidden rounded-2xl border border-line">
                <table className="w-full text-sm">
                    <thead className="bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-ink-faint">
                        <tr>
                            <th className="px-4 py-2.5 text-left">Product</th>
                            <th className="px-4 py-2.5 text-right">Qty</th>
                            <th className="px-4 py-2.5 text-right">Price</th>
                            <th className="px-4 py-2.5 text-right">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        {order.items.map((i) => (
                            <tr key={i.product_id} className="border-t border-line">
                                <td className="px-4 py-3 font-medium">{titleCase(i.product)}</td>
                                <td className="px-4 py-3 text-right tabular-nums">{i.quantity}</td>
                                <td className="px-4 py-3 text-right tabular-nums text-ink-soft">{formatMoney(i.price)}</td>
                                <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatMoney(i.quantity * i.price)}</td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr className="border-t border-line bg-zinc-50">
                            <td className="px-4 py-3 text-xs text-ink-soft" colSpan={3}>
                                {units} {units === 1 ? 'item' : 'items'} from your store
                            </td>
                            <td className="px-4 py-3 text-right font-bold tabular-nums">{formatMoney(order.total)}</td>
                        </tr>
                    </tfoot>
                </table>
            </div>

            {order.discount_code && (
                <p className="text-xs text-ink-faint">Prices shown are what the customer paid, after the discount.</p>
            )}
        </div>
    )
}

const STATUS_TONES = {
    Processing: 'border-accent-100 bg-accent-50 text-accent-600',
    Shipped: 'border-brand-100 bg-brand-50 text-brand-700',
    Delivered: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

function StatusSelect({ value, onChange }) {
    return (
        <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-label="Order status"
            className={`h-8 cursor-pointer rounded-full border px-2.5 text-[11px] font-bold outline-none transition focus:shadow-ring ${
                STATUS_TONES[value] ?? 'border-line bg-zinc-100 text-ink-soft'
            }`}
        >
            {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
    )
}

export function BagIcon() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-[18px]">
            <path d="M5 7h14l-1 11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 7Z" strokeLinejoin="round" />
            <path d="M9 8V6a3 3 0 0 1 6 0v2" strokeLinecap="round" />
        </svg>
    )
}
