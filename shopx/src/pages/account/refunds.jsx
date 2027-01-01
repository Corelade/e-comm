import { useState } from "react";
import { Link } from "react-router-dom";
import Layout from "../templates/layout";
import Button from "../../components/buttons/button";
import { Skeleton } from "../../components/loader/loader";
import { useApiGet } from "../../lib/api";
import { formatDate, formatMoney, REFUND_TONES, titleCase } from "../../lib/format";

const PAGE_SIZE = 10;

export default function RefundsPage() {
    const [page, setPage] = useState(1);
    const { data, loading, error, reload } = useApiGet(`refunds/?page=${page}&page_size=${PAGE_SIZE}`);
    const refunds = data?.results ?? [];
    const total = data?.count ?? 0;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

    return (
        <Layout login_required={true}>
            <section className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
                <nav className="mb-6 flex items-center gap-2 text-xs font-medium text-ink-faint">
                    <Link to="/" className="transition-colors hover:text-ink">Marketplace</Link>
                    <span>/</span>
                    <Link to="/account" className="transition-colors hover:text-ink">Account</Link>
                    <span>/</span>
                    <span className="text-ink">Refunds</span>
                </nav>

                <h1 className="text-4xl font-bold sm:text-5xl">Refund history</h1>
                <p className="mt-1.5 text-sm text-ink-soft">To request a refund, open the order and choose the item.</p>

                <section className="card mt-8 overflow-hidden">
                    {error ? (
                        <div className="p-5" role="alert">
                            <p className="text-sm font-medium text-red-700">{error}</p>
                            <button type="button" onClick={reload} className="mt-2 cursor-pointer text-xs font-semibold text-brand-600">
                                Try again
                            </button>
                        </div>
                    ) : loading ? (
                        <div className="space-y-3 p-5">
                            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20" />)}
                        </div>
                    ) : refunds.length === 0 ? (
                        <div className="px-6 py-14 text-center">
                            <p className="text-sm text-ink-soft">You haven't requested any refunds.</p>
                            <Link to="/account" className="mt-3 inline-block text-sm font-semibold text-brand-600 hover:text-brand-700">
                                See your orders →
                            </Link>
                        </div>
                    ) : (
                        <ul className="divide-y divide-line">
                            {refunds.map((r) => <RefundRow key={r.refund_id} refund={r} />)}
                        </ul>
                    )}

                    {pages > 1 && !error && (
                        <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-xs text-ink-soft">
                            <span className="tabular-nums">Page {page} of {pages}</span>
                            <div className="flex items-center gap-2">
                                <Button text="Previous" variant="secondary" size="sm" block={false} disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} />
                                <Button text="Next" variant="secondary" size="sm" block={false} disabled={page >= pages || loading} onClick={() => setPage(page + 1)} />
                            </div>
                        </div>
                    )}
                </section>
            </section>
        </Layout>
    )
}

function RefundRow({ refund }) {
    return (
        <li className="flex items-start gap-4 px-5 py-4">
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{refund.quantity}× {titleCase(refund.product)}</p>
                <p className="mt-0.5 text-xs text-ink-faint">
                    {titleCase(refund.business)} · order{' '}
                    <Link to={`/account/orders/${refund.order_id}`} className="font-mono font-semibold text-ink-soft hover:text-ink">
                        {refund.order_id}
                    </Link>
                </p>
                <p className="mt-0.5 text-xs text-ink-faint">
                    Requested {formatDate(refund.created_at, true)}
                    {refund.resolved_at && ` · ${refund.status.toLowerCase()} ${formatDate(refund.resolved_at, true)}`}
                </p>
                {refund.reason && <p className="mt-2 text-sm break-words text-ink-soft">“{refund.reason}”</p>}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2">
                <span className="text-sm font-bold tabular-nums">{formatMoney(refund.amount)}</span>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${REFUND_TONES[refund.status]}`}>{refund.status}</span>
            </div>
        </li>
    )
}
