import { useState } from "react";
import { useParams } from "react-router-dom";
import { api, errorMessage } from "../../../lib/api";
import { formatDate, formatMoney, REFUND_TONES, titleCase } from "../../../lib/format";
import { StatCard } from "./dashboard";
import { BagIcon } from "./orders";
import Button from "../../../components/buttons/button";
import Modal from "../../../components/admin/modal";
import {
    TableCard, Table, TableLoading, TableEmpty, ErrorCard, Segmented, rowClass, cellClass,
} from "../../../components/admin/table";
import { useStoreCache, useStoreData } from "../store_cache";

const STATUSES = ['Pending', 'Accepted', 'Rejected'];
const PAGE_SIZE = 25;

const COLUMNS = [
    { label: 'Order' },
    { label: 'Customer' },
    { label: 'Item' },
    { label: 'Reason' },
    { label: 'Requested' },
    { label: 'Amount', align: 'right' },
    { label: 'Status', align: 'right' },
];

export default function Refunds() {
    const { storeName } = useParams();
    const cache = useStoreCache();
    const [filter, setFilter] = useState('all');
    const [page, setPage] = useState(1);
    const [deciding, setDeciding] = useState(null);  // { refund, decision } waiting for confirmation

    const base = `admin_store/${storeName}/refunds`;
    const params = new URLSearchParams({ page, page_size: PAGE_SIZE });
    if (filter !== 'all') params.set('status', filter);
    const { data, loading, error, reload } = useStoreData(`${base}?${params}`);

    const rows = data?.results ?? [];
    const summary = data?.summary ?? {};
    const total = data?.count ?? 0;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const pending = summary.pending ?? 0;

    const changeFilter = (value) => { setFilter(value); setPage(1); };

    const onDecided = () => {
        setDeciding(null);
        cache.invalidate(base);
        // an accepted refund lowers the store's revenue, so these fetch again when next shown
        for (const page of ['orders', 'reports', 'customers']) cache.invalidate(`admin_store/${storeName}/${page}`);
        // deciding the last request on a filtered page can leave that page empty
        if (rows.length === 1 && page > 1 && filter !== 'all') setPage(page - 1);
        else reload();
    };

    if (error) return <ErrorCard message={error} onRetry={reload} />;

    return (
        <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    title="Waiting for you"
                    figure={pending.toLocaleString()}
                    note={pending ? 'accept or reject' : 'all caught up'}
                    tone={pending ? 'warn' : 'good'}
                    icon={<BagIcon />}
                />
                <StatCard title="Accepted" figure={(summary.accepted ?? 0).toLocaleString()} note="all time" icon={<BagIcon />} />
                <StatCard title="Rejected" figure={(summary.rejected ?? 0).toLocaleString()} note="all time" icon={<BagIcon />} />
                <StatCard title="Refunded" figure={formatMoney(summary.refunded)} note="paid back to buyers" icon={<BagIcon />} />
            </div>

            <TableCard
                title="Refund requests"
                subtitle={loading ? 'Loading…' : `${total.toLocaleString()} ${total === 1 ? 'request' : 'requests'}`}
                action={
                    <Segmented
                        label="Filter by status"
                        value={filter}
                        onChange={changeFilter}
                        options={[{ value: 'all', label: 'All' }, ...STATUSES.map((s) => ({ value: s, label: s }))]}
                    />
                }
            >
                {loading ? (
                    <TableLoading />
                ) : rows.length === 0 ? (
                    <TableEmpty
                        icon={<BagIcon />}
                        title={filter === 'all' ? 'No refund requests' : `No ${filter.toLowerCase()} refunds`}
                        text="When a customer asks for a refund on one of your products, it shows up here."
                    />
                ) : (
                    <Table columns={COLUMNS} minWidth={900}>
                        {rows.map((r) => (
                            <tr key={r.refund_id} className={rowClass}>
                                <td className={`${cellClass} font-mono text-xs font-semibold`}>{r.order_id}</td>
                                <td className={cellClass}>
                                    <p className="font-medium">{titleCase(r.customer)}</p>
                                    <p className="text-[11px] text-ink-faint">{r.email}</p>
                                </td>
                                <td className={cellClass}>{r.quantity}× {titleCase(r.product)}</td>
                                <td className={`${cellClass} max-w-[240px] break-words text-ink-soft`}>{r.reason || '—'}</td>
                                <td className={`${cellClass} whitespace-nowrap text-ink-soft`}>{formatDate(r.created_at, true)}</td>
                                <td className={`${cellClass} text-right font-semibold tabular-nums`}>{formatMoney(r.amount)}</td>
                                <td className={`${cellClass} text-right`}>
                                    {r.status === 'Pending' ? (
                                        <div className="flex justify-end gap-2">
                                            <Button text="Reject" variant="secondary" size="sm" block={false} onClick={() => setDeciding({ refund: r, decision: 'Rejected' })} />
                                            <Button text="Accept" size="sm" block={false} onClick={() => setDeciding({ refund: r, decision: 'Accepted' })} />
                                        </div>
                                    ) : (
                                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${REFUND_TONES[r.status]}`}>{r.status}</span>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </Table>
                )}

                {pages > 1 && (
                    <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-xs text-ink-soft">
                        <span className="tabular-nums">Page {page} of {pages}</span>
                        <div className="flex items-center gap-2">
                            <Button text="Previous" variant="secondary" size="sm" block={false} disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} />
                            <Button text="Next" variant="secondary" size="sm" block={false} disabled={page >= pages || loading} onClick={() => setPage(page + 1)} />
                        </div>
                    </div>
                )}
            </TableCard>

            <Modal
                open={deciding !== null}
                title={deciding?.decision === 'Accepted' ? 'Accept this refund?' : 'Reject this refund?'}
                subtitle={deciding ? `${deciding.refund.quantity}× ${titleCase(deciding.refund.product)} for ${titleCase(deciding.refund.customer)}` : ''}
                onClose={() => setDeciding(null)}
            >
                {deciding && <Confirm {...deciding} base={base} onDone={onDecided} onCancel={() => setDeciding(null)} />}
            </Modal>
        </div>
    )
}

function Confirm({ refund, decision, base, onDone, onCancel }) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const accepting = decision === 'Accepted';

    const save = async () => {
        setSaving(true);
        setError(null);
        const result = await api(`${base}/${refund.refund_id}`, { method: 'PATCH', body: { status: decision } });
        setSaving(false);
        if (result.ok) onDone();
        else setError(errorMessage(result, 'Could not update this refund.'));
    };

    return (
        <div className="space-y-5 px-6 py-5">
            <p className="text-sm text-ink-soft">
                {accepting
                    ? <><strong className="text-ink">{formatMoney(refund.amount)}</strong> moves from your account balance to the buyer's. This can't be undone.</>
                    : 'No money moves. The buyer will see that you rejected the request.'}
            </p>
            {error && <p className="text-sm font-medium text-red-600" role="alert">{error}</p>}
            <div className="flex justify-end gap-2">
                <Button text="Cancel" variant="secondary" block={false} disabled={saving} onClick={onCancel} />
                <Button text={accepting ? 'Accept refund' : 'Reject refund'} variant={accepting ? 'primary' : 'danger'} block={false} loading={saving} onClick={save} />
            </div>
        </div>
    )
}
