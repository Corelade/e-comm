import { Link, useParams } from "react-router-dom";
import Layout from "../templates/layout";
import { Skeleton } from "../../components/loader/loader";
import { ProductTile } from "../../components/product/product";
import { useApiGet } from "../../lib/api";
import { formatDate, formatMoney, STATUS_TONES, titleCase } from "../../lib/format";

const STEPS = ['Processing', 'Shipped', 'Delivered'];

export default function OrderPage() {
    const { orderId } = useParams();
    const { data: order, loading, error, reload } = useApiGet(`orders/${orderId}`);

    return (
        <Layout login_required={true}>
            <section className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
                <nav className="mb-6 flex items-center gap-2 text-xs font-medium text-ink-faint">
                    <Link to="/" className="transition-colors hover:text-ink">Marketplace</Link>
                    <span>/</span>
                    <Link to="/account" className="transition-colors hover:text-ink">Account</Link>
                    <span>/</span>
                    <span className="font-mono text-ink">{orderId}</span>
                </nav>

                {error ? (
                    <div className="card px-6 py-16 text-center">
                        <h1 className="text-2xl font-bold">We couldn’t find that order</h1>
                        <p className="mt-2 text-sm text-ink-soft">{error}</p>
                        <div className="mt-5 flex justify-center gap-4 text-sm font-semibold">
                            <button type="button" onClick={reload} className="cursor-pointer text-ink-soft hover:text-ink">Try again</button>
                            <Link to="/account" className="text-brand-600 hover:text-brand-700">Back to your orders →</Link>
                        </div>
                    </div>
                ) : loading || !order ? (
                    <div className="space-y-4">
                        <Skeleton className="h-12 w-1/2" />
                        <Skeleton className="h-24" />
                        <Skeleton className="h-64" />
                    </div>
                ) : (
                    <OrderDetails order={order} />
                )}
            </section>
        </Layout>
    )
}

function OrderDetails({ order }) {
    const units = order.items.reduce((sum, i) => sum + i.quantity, 0);
    const stores = order.stores.length;
    const storeStatus = Object.fromEntries(order.stores.map((s) => [s.business, s.status]));

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-4xl font-bold sm:text-5xl">Order details</h1>
                    <p className="mt-2 text-sm text-ink-soft">
                        <span className="font-mono font-semibold text-ink">{order.order_id}</span>
                        {' · '}placed {formatDate(order.time_placed, true)}
                    </p>
                </div>
                <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${STATUS_TONES[order.status] ?? 'bg-zinc-100 text-ink-soft'}`}>
                    {order.status}
                </span>
            </div>

            <Progress status={order.status} />

            <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.7fr_1fr]">
                <section className="card overflow-hidden">
                    <div className="border-b border-line px-5 py-4">
                        <h2 className="font-sans text-sm font-bold tracking-normal">Items</h2>
                        <p className="mt-0.5 text-xs text-ink-faint">
                            {units} {units === 1 ? 'item' : 'items'} from {stores} {stores === 1 ? 'store' : 'stores'}
                        </p>
                    </div>
                    <ul className="divide-y divide-line">
                        {order.items.map((item) => (
                            <li key={item.product_id} className="flex items-center gap-4 px-5 py-4">
                                <ProductTile name={item.product} className="size-16 shrink-0 rounded-2xl" textClass="text-xl" />
                                <div className="min-w-0 flex-1">
                                    <Link
                                        to={`/product/${item.product_id}`}
                                        className="block truncate text-sm font-semibold transition-colors hover:text-brand-600"
                                    >
                                        {titleCase(item.product)}
                                    </Link>
                                    <p className="mt-0.5 truncate text-xs text-ink-faint">
                                        {titleCase(item.business)}
                                        {/* stores ship separately, so say how far each one has got */}
                                        {stores > 1 && ` · ${storeStatus[item.business]}`}
                                    </p>
                                    <p className="mt-1 text-xs text-ink-soft tabular-nums">
                                        {item.quantity} × {formatMoney(item.price)}
                                    </p>
                                </div>
                                <span className="text-sm font-bold tabular-nums">{formatMoney(item.price * item.quantity)}</span>
                            </li>
                        ))}
                    </ul>
                </section>

                <aside className="card p-5">
                    <h2 className="font-sans text-sm font-bold tracking-normal">Summary</h2>
                    <dl className="mt-4 space-y-2.5 text-sm">
                        <div className="flex justify-between">
                            <dt className="text-ink-soft">Items</dt>
                            <dd className="tabular-nums">{units}</dd>
                        </div>
                        {order.discount_code && (
                            <div className="flex justify-between">
                                <dt className="text-ink-soft">Discount code</dt>
                                <dd className="font-mono text-xs font-semibold">{order.discount_code}</dd>
                            </div>
                        )}
                        <div className="flex justify-between">
                            <dt className="text-ink-soft">Paid with</dt>
                            <dd>Account balance</dd>
                        </div>
                    </dl>
                    <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
                        <span className="text-sm font-semibold">Total paid</span>
                        <span className="font-display text-3xl font-bold tracking-[-0.04em] tabular-nums">{formatMoney(order.amount)}</span>
                    </div>
                    {order.discount_code && (
                        <p className="mt-2 text-xs text-ink-faint">Item prices already include the discount.</p>
                    )}
                </aside>
            </div>
        </>
    )
}

/** Processing → Shipped → Delivered, with the steps reached so far filled in. */
function Progress({ status }) {
    // a partially shipped order stays on the first step until every store has shipped
    const reached = Math.max(STEPS.indexOf(status), 0);
    return (
        <ol className="mt-8 grid grid-cols-3 gap-2" aria-label="Order progress">
            {STEPS.map((step, i) => {
                const done = i <= reached;
                return (
                    <li key={step} aria-current={i === reached ? 'step' : undefined}>
                        <span className={`block h-1.5 rounded-full ${done ? 'bg-ink' : 'bg-stone-200'}`} />
                        <span className={`mt-2 block text-xs font-semibold ${done ? 'text-ink' : 'text-ink-faint'}`}>{step}</span>
                    </li>
                )
            })}
        </ol>
    )
}
