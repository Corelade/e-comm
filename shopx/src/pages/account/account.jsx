import { useState } from "react";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import Layout from "../templates/layout";
import Button from "../../components/buttons/button";
import { Skeleton } from "../../components/loader/loader";
import { api, errorMessage, useApiGet } from "../../lib/api";
import { formatDate, formatMoney, STATUS_TONES, titleCase } from "../../lib/format";
import { getIndex } from "../../redux/slices/indexSlice";

const PRESETS = [50, 100, 250, 500];
const PAGE_SIZE = 10;

export default function AccountPage() {
    const user = useSelector((state) => state.index.user);
    const [page, setPage] = useState(1);
    const { data, loading, error, reload } = useApiGet(`orders/?page=${page}&page_size=${PAGE_SIZE}`);
    const orders = data?.results ?? [];
    const total = data?.count ?? 0;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

    return (
        <Layout login_required={true}>
            <section className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
                <nav className="mb-6 flex items-center gap-2 text-xs font-medium text-ink-faint">
                    <Link to="/" className="transition hover:text-ink">Marketplace</Link>
                    <span>/</span>
                    <span className="text-ink">Account</span>
                </nav>

                <h1 className="text-4xl font-bold sm:text-5xl">
                    {user?.username ? `Hi, ${titleCase(user.username)}` : 'Your account'}
                </h1>
                <p className="mt-1.5 text-sm text-ink-soft">Your balance and everything you've ordered.</p>

                <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_1.7fr]">
                    <Wallet balance={Number(user?.account_balance) || 0} />

                    <section className="card overflow-hidden">
                        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                            <div>
                                <h2 className="text-sm font-bold">Order history</h2>
                                <p className="mt-0.5 text-xs text-ink-faint">
                                    {loading && !data ? 'Loading…' : `${total.toLocaleString()} ${total === 1 ? 'order' : 'orders'}`}
                                </p>
                            </div>
                            <Link to="/account/refunds" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
                                Refund history →
                            </Link>
                        </div>

                        {error ? (
                            <div className="p-5">
                                <p className="text-sm font-medium text-red-700">{error}</p>
                                <button type="button" onClick={reload} className="mt-2 cursor-pointer text-xs font-semibold text-brand-600">
                                    Try again
                                </button>
                            </div>
                        ) : loading ? (
                            <div className="space-y-3 p-5">
                                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20" />)}
                            </div>
                        ) : orders.length === 0 ? (
                            <div className="px-6 py-14 text-center">
                                <p className="text-sm text-ink-soft">You haven't ordered anything yet.</p>
                                <Link to="/" className="mt-3 inline-block text-sm font-semibold text-brand-600 hover:text-brand-700">
                                    Start shopping →
                                </Link>
                            </div>
                        ) : (
                            <ul className="divide-y divide-line">
                                {orders.map((o) => <OrderRow key={o.order_id} order={o} />)}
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
                </div>
            </section>
        </Layout>
    )
}

function OrderRow({ order }) {
    const units = order.items.reduce((sum, i) => sum + i.quantity, 0);
    return (
        <li>
            <Link
                to={`/account/orders/${order.order_id}`}
                className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-stone-50"
            >
                <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs font-semibold">{order.order_id}</p>
                    <p className="mt-0.5 text-xs text-ink-faint">
                        {formatDate(order.time_placed, true)} · {units} {units === 1 ? 'item' : 'items'}
                    </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_TONES[order.status] ?? 'bg-zinc-100 text-ink-soft'}`}>
                    {order.status}
                </span>
                <span className="w-20 text-right text-sm font-bold tabular-nums">{formatMoney(order.amount)}</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4 shrink-0 text-ink-faint" aria-hidden="true">
                    <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            </Link>
        </li>
    )
}

function Wallet({ balance }) {
    const dispatch = useDispatch();
    const [amount, setAmount] = useState('');
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null);

    const value = Number(amount);
    const invalid = !(value > 0 && value <= 100000);

    const topUp = async () => {
        setSaving(true);
        setMessage(null);
        const result = await api('account/top-up', { method: 'POST', body: { amount: value } });
        setSaving(false);
        if (result.ok) {
            setMessage({ ok: true, text: `${formatMoney(value)} added to your balance.` });
            setAmount('');
            dispatch(getIndex());
        } else {
            setMessage({ ok: false, text: errorMessage(result, 'Could not add funds.') });
        }
    };

    return (
        <section className="card p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Account balance</p>
            <p className="mt-2 font-display text-5xl font-bold tracking-[-0.04em] tabular-nums">{formatMoney(balance)}</p>
            <p className="mt-1 text-xs text-ink-faint">Orders are paid from this balance.</p>

            <div className="mt-6 border-t border-line pt-5">
                <h2 className="text-sm font-bold">Add funds</h2>
                <div className="mt-3 grid grid-cols-4 gap-2">
                    {PRESETS.map((p) => (
                        <button
                            key={p}
                            type="button"
                            onClick={() => setAmount(String(p))}
                            aria-pressed={value === p}
                            className={`h-10 cursor-pointer rounded-full border text-sm font-semibold transition ${
                                value === p
                                    ? 'border-ink bg-ink text-white'
                                    : 'border-line bg-white text-ink-soft hover:border-ink/25'
                            }`}
                        >
                            ${p}
                        </button>
                    ))}
                </div>
                <form
                    className="mt-3 flex gap-2"
                    onSubmit={(e) => { e.preventDefault(); if (!invalid) topUp(); }}
                >
                    <input
                        type="number"
                        min="1"
                        max="100000"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="Other amount"
                        aria-label="Amount to add"
                        className="h-11 min-w-0 flex-1 rounded-full border border-line bg-white px-3.5 text-sm outline-none transition
                                   placeholder:text-ink-faint focus:border-brand-500 focus:shadow-ring"
                    />
                    <Button text="Add" type="submit" block={false} loading={saving} disabled={invalid} />
                </form>
                {message && (
                    <p className={`mt-2 text-xs font-medium ${message.ok ? 'text-emerald-700' : 'text-red-600'}`} role="status">
                        {message.text}
                    </p>
                )}
            </div>
        </section>
    )
}
