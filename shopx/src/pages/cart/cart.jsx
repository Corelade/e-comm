import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import Layout from "../templates/layout";
import Button from "../../components/buttons/button";
import { Skeleton } from "../../components/loader/loader";
import { formatMoney, formatPrice, titleCase } from "../../lib/format";
import { api, errorMessage, useApiGet } from "../../lib/api";
import { getIndex } from "../../redux/slices/indexSlice";
import {
    clearCart,
    removeItem,
    setQuantity,
} from "../../redux/slices/cartSlice";

export default function CartPage() {
    const dispatch = useDispatch();
    const items = useSelector((state) => state.cart.items);
    const indexLoading = useSelector((state) => state.index.loading);
    // live price and stock for just the products in the cart
    const ids = items.map((i) => i.id).sort((a, b) => a - b).join(',');
    const { data: liveProducts, loading: liveLoading } = useApiGet(`products/?ids=${ids || '0'}&page_size=100`);
    const products = liveProducts?.results;
    const loading = indexLoading || (items.length > 0 && liveLoading);
    const is_authenticated = useSelector((state) => state.index.is_authenticated);
    const user = useSelector((state) => state.index.user);
    const [discount, setDiscount] = useState(null);

    const [placing, setPlacing] = useState(false);
    const [error, setError] = useState(null);
    const [receipt, setReceipt] = useState(null);

    /* Cart entries hold a snapshot from when the item was added. Re-check them
       against the live catalogue so price changes and sold-out items show up. */
    const lines = useMemo(() => items.map((item) => {
        const live = (products ?? []).find((p) => p.id === item.id);
        const stock = Number(live?.quantity) || 0;
        const price = live ? Number(live.price) || 0 : item.price;

        return {
            ...item,
            price,
            business: live?.business,
            stock,
            unavailable: !live || live.deleted || stock <= 0,
            overStock: !!live && stock > 0 && item.quantity > stock,
            repriced: !!live && Number(live.price) !== Number(item.price),
        };
    }), [items, products]);

    const buyable = lines.filter((l) => !l.unavailable);
    const subtotal = buyable.reduce(
        (sum, l) => sum + l.price * Math.min(l.quantity, l.stock),
        0
    );
    const units = buyable.reduce((sum, l) => sum + Math.min(l.quantity, l.stock), 0);
    // mirrors the server: the code only discounts items from the store that issued it
    const savings = discount
        ? Math.round(buyable
            .filter((l) => l.business === discount.business)
            .reduce((sum, l) => sum + l.price * Math.min(l.quantity, l.stock) * discount.percent / 100, 0) * 100) / 100
        : 0;
    const total = subtotal - savings;
    const balance = Number(user?.account_balance) || 0;
    const shortfall = is_authenticated && !loading && total > balance ? total - balance : 0;
    const blocked = buyable.length === 0 || lines.some((l) => l.overStock) || shortfall > 0;

    const checkout = async () => {
        setPlacing(true);
        setError(null);
        try {
            const query = discount ? `?discount=${encodeURIComponent(discount.code)}` : '';
            const url = `${import.meta.env.VITE_API_URL}products/place-order${query}`;
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Token ${localStorage.getItem('authToken')}`,
                },
                body: JSON.stringify(
                    buyable.map((l) => ({ id: l.id, quantity: Math.min(l.quantity, l.stock) }))
                ),
            });
            const data = await response.json();

            if (response.ok) {
                setReceipt({
                    order: data?.order_data ?? null,
                    unprocessed: data?.extra_info?.unprocessed ?? [],
                });
                dispatch(clearCart());
                dispatch(getIndex());
            } else {
                setError(
                    data?.detail ??
                    data?.message ??
                    'We could not place that order.'
                );
            }
        } catch (err) {
            console.log(err);
            setError('Could not reach the server. Please try again.');
        } finally {
            setPlacing(false);
        }
    };

    if (receipt) {
        return (
            <Layout>
                <OrderConfirmation receipt={receipt} />
            </Layout>
        )
    }

    return (
        <Layout>
            <section className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
                <nav className="mb-6 flex items-center gap-2 text-xs font-medium text-ink-faint">
                    <Link to="/" className="transition hover:text-ink">Marketplace</Link>
                    <span>/</span>
                    <span className="text-ink">Cart</span>
                </nav>

                <h1 className="text-4xl font-bold sm:text-5xl">Your cart</h1>
                <p className="mt-1.5 text-sm text-ink-soft">
                    {loading
                        ? 'Checking current prices and stock…'
                        : items.length === 0
                            ? 'Nothing here yet.'
                            : `${items.length} ${items.length === 1 ? 'product' : 'products'}, ${units} ${units === 1 ? 'unit' : 'units'}`}
                </p>

                {items.length === 0 ? (
                    <EmptyCart />
                ) : (
                    <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.7fr_1fr]">
                        <div className="card divide-y divide-line overflow-hidden">
                            {loading
                                ? Array.from({ length: 3 }).map((_, i) => (
                                    <div key={i} className="flex gap-4 p-4">
                                        <Skeleton className="size-20 shrink-0 rounded-2xl" />
                                        <div className="flex-1 space-y-2.5 py-1">
                                            <Skeleton className="h-4 w-2/5" />
                                            <Skeleton className="h-3 w-1/4" />
                                            <Skeleton className="h-8 w-28" />
                                        </div>
                                    </div>
                                ))
                                : lines.map((line) => (
                                    <CartLine
                                        key={line.id}
                                        line={line}
                                        onQuantity={(quantity) => dispatch(setQuantity({ id: line.id, quantity }))}
                                        onRemove={() => dispatch(removeItem(line.id))}
                                    />
                                ))}

                            <div className="flex items-center justify-between px-4 py-3">
                                <button
                                    type="button"
                                    onClick={() => dispatch(clearCart())}
                                    className="cursor-pointer text-xs font-semibold text-ink-faint transition hover:text-red-600"
                                >
                                    Clear cart
                                </button>
                                <Link
                                    to="/"
                                    className="text-xs font-semibold text-brand-600 transition hover:text-brand-700"
                                >
                                    Continue shopping →
                                </Link>
                            </div>
                        </div>

                        <OrderSummary
                            subtotal={subtotal}
                            savings={savings}
                            total={total}
                            balance={balance}
                            shortfall={shortfall}
                            discount={discount}
                            onDiscount={setDiscount}
                            units={units}
                            blocked={blocked}
                            placing={placing}
                            error={error}
                            is_authenticated={is_authenticated}
                            hasUnavailable={lines.some((l) => l.unavailable)}
                            onCheckout={checkout}
                        />
                    </div>
                )}
            </section>
        </Layout>
    )
}

function CartLine({ line, onQuantity, onRemove }) {
    const { name, price, quantity, stock, unavailable, overStock, repriced } = line;
    const label = titleCase(name ?? '');

    return (
        <div className={`flex gap-4 p-4 ${unavailable ? 'opacity-60' : ''}`}>
            <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-[#e2e8ff] font-display text-xl font-bold tracking-tight text-[#1d2a80]">
                {label.slice(0, 2) || '??'}
            </span>

            <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold" title={label}>{label}</h3>
                    <p className="mt-0.5 text-xs text-ink-faint">
                        {formatPrice(price)} each
                        {!unavailable && ` · ${stock} in stock`}
                    </p>

                    {unavailable && (
                        <p className="mt-1.5 text-xs font-semibold text-red-600">
                            No longer available — remove it to check out
                        </p>
                    )}
                    {overStock && (
                        <p className="mt-1.5 text-xs font-semibold text-accent-600">
                            Only {stock} left — reduce the quantity to continue
                        </p>
                    )}
                    {repriced && !unavailable && (
                        <p className="mt-1.5 text-xs font-medium text-ink-soft">
                            Price updated since you added this
                        </p>
                    )}
                </div>

                <div className="flex shrink-0 items-center gap-3">
                    {!unavailable && (
                        <QuantityStepper
                            value={quantity}
                            max={stock}
                            onChange={onQuantity}
                        />
                    )}

                    <span className="w-20 text-right text-sm font-bold tabular-nums">
                        {unavailable ? '—' : formatPrice(price * Math.min(quantity, stock))}
                    </span>

                    <button
                        type="button"
                        onClick={onRemove}
                        aria-label={`Remove ${label} from cart`}
                        className="grid size-8 cursor-pointer place-items-center rounded-lg text-ink-faint transition hover:bg-red-50 hover:text-red-600"
                    >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4">
                            <path d="M5 7h14M10 7V5.5A1.5 1.5 0 0 1 11.5 4h1A1.5 1.5 0 0 1 14 5.5V7m-7 0 .8 11.1A2 2 0 0 0 9.8 20h4.4a2 2 0 0 0 2-1.9L17 7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </button>
                </div>
            </div>
        </div>
    )
}

function QuantityStepper({ value, max, onChange }) {
    return (
        <div className="flex h-9 items-center rounded-full border border-line bg-white">
            <button
                type="button"
                onClick={() => onChange(value - 1)}
                aria-label="Decrease quantity"
                className="grid size-9 cursor-pointer place-items-center rounded-l-full text-ink-soft transition hover:bg-zinc-100 hover:text-ink"
            >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="size-3.5">
                    <path d="M5 12h14" strokeLinecap="round" />
                </svg>
            </button>

            <span className="w-8 text-center text-sm font-semibold tabular-nums">{value}</span>

            <button
                type="button"
                onClick={() => onChange(Math.min(value + 1, max))}
                disabled={value >= max}
                aria-label="Increase quantity"
                className={`grid size-9 place-items-center rounded-r-full transition ${
                    value >= max
                        ? 'cursor-not-allowed text-ink-faint/50'
                        : 'cursor-pointer text-ink-soft hover:bg-zinc-100 hover:text-ink'
                }`}
            >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="size-3.5">
                    <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                </svg>
            </button>
        </div>
    )
}

function OrderSummary({
    subtotal, savings, total, balance, shortfall, discount, onDiscount,
    units, blocked, placing, error,
    is_authenticated, hasUnavailable, onCheckout,
}) {
    return (
        <aside className="card p-5 sm:p-6 lg:sticky lg:top-24">
            <h2 className="text-sm font-bold">Order summary</h2>

            <dl className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between">
                    <dt className="text-ink-soft">Items</dt>
                    <dd className="font-medium tabular-nums">{units}</dd>
                </div>
                <div className="flex justify-between">
                    <dt className="text-ink-soft">Subtotal</dt>
                    <dd className="font-medium tabular-nums">{formatPrice(subtotal)}</dd>
                </div>
                {discount && (
                    <div className="flex justify-between text-emerald-700">
                        <dt>
                            {discount.code} · {discount.percent}% off {titleCase(discount.business)}
                        </dt>
                        <dd className="font-medium tabular-nums">−{formatMoney(savings)}</dd>
                    </div>
                )}
                <div className="flex justify-between">
                    <dt className="text-ink-soft">Delivery</dt>
                    <dd className="text-xs font-medium text-ink-faint">Calculated later</dd>
                </div>
            </dl>

            <div className="mt-5 flex items-baseline justify-between border-t border-line pt-4">
                <span className="text-sm font-bold">Total</span>
                <span className="font-display text-3xl font-bold tracking-[-0.04em] tabular-nums">
                    {formatMoney(total)}
                </span>
            </div>

            {is_authenticated && <DiscountCode discount={discount} onChange={onDiscount} savings={savings} />}

            {is_authenticated && (
                <div className={`mt-4 flex items-center justify-between rounded-2xl px-3.5 py-3 text-xs ${
                    shortfall ? 'border border-accent-100 bg-accent-50 text-accent-600' : 'bg-zinc-50 text-ink-soft'
                }`}>
                    <span>
                        Balance: <strong className="tabular-nums">{formatMoney(balance)}</strong>
                        {shortfall > 0 && <> · {formatMoney(shortfall)} short</>}
                    </span>
                    <Link to="/account" className="font-semibold text-brand-600 transition hover:text-brand-700">
                        Add funds
                    </Link>
                </div>
            )}

            {hasUnavailable && (
                <p className="mt-4 rounded-2xl bg-zinc-50 px-3.5 py-3 text-xs leading-relaxed text-ink-soft">
                    Unavailable items are excluded from this total and won't be ordered.
                </p>
            )}

            {error && (
                <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-700">
                    {error}
                </p>
            )}

            {is_authenticated ? (
                <Button
                    text="Place order"
                    className="mt-5"
                    size="lg"
                    loading={placing}
                    disabled={blocked}
                    onClick={onCheckout}
                />
            ) : (
                <>
                    <Link
                        to="/login"
                        className="mt-5 flex h-12 w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-white transition-colors hover:bg-zinc-800"
                    >
                        Log in to check out
                    </Link>
                    <p className="mt-3 text-center text-xs text-ink-faint">
                        Your cart is saved on this device.
                    </p>
                </>
            )}

            <p className="mt-4 text-center text-[11px] leading-relaxed text-ink-faint">
                Orders are paid from your OpenMarket account balance.
            </p>
        </aside>
    )
}

function DiscountCode({ discount, onChange, savings }) {
    const [code, setCode] = useState('');
    const [checking, setChecking] = useState(false);
    const [error, setError] = useState(null);

    const apply = async () => {
        setChecking(true);
        setError(null);
        const result = await api(`discounts/check?code=${encodeURIComponent(code.trim())}`);
        setChecking(false);
        if (result.ok) {
            onChange(result.data);
            setCode('');
        } else {
            setError(errorMessage(result, 'That code is not valid.'));
        }
    };

    if (discount) {
        return (
            <div className="mt-4 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                <span>
                    <strong className="font-mono">{discount.code}</strong> applied
                    {savings === 0 && ` — no ${titleCase(discount.business)} items in your cart`}
                </span>
                <button
                    type="button"
                    onClick={() => onChange(null)}
                    className="cursor-pointer font-semibold transition hover:text-emerald-950"
                >
                    Remove
                </button>
            </div>
        )
    }

    return (
        <div className="mt-4">
            <form
                className="flex gap-2"
                onSubmit={(e) => { e.preventDefault(); if (code.trim()) apply(); }}
            >
                <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="Discount code"
                    aria-label="Discount code"
                    className="h-10 min-w-0 flex-1 rounded-full border border-line bg-white px-3 font-mono text-sm uppercase outline-none transition
                               placeholder:font-sans placeholder:normal-case placeholder:text-ink-faint focus:border-brand-500 focus:shadow-ring"
                />
                <Button text="Apply" type="submit" variant="secondary" size="sm" block={false} loading={checking} disabled={!code.trim()} className="h-10" />
            </form>
            {error && <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>}
        </div>
    )
}

function OrderConfirmation({ receipt }) {
    const { order, unprocessed } = receipt;

    return (
        <section className="mx-auto w-full max-w-xl px-4 py-16 sm:px-6">
            <div className="card p-8 text-center">
                <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" className="size-7">
                        <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </div>

                <h1 className="mt-5 text-3xl font-bold">Order placed</h1>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                    Thanks — the sellers have been notified and will start processing it.
                </p>

                {order && (
                    <dl className="mt-7 divide-y divide-line rounded-2xl border border-line text-left text-sm">
                        <div className="flex justify-between px-4 py-3">
                            <dt className="text-ink-soft">Order ID</dt>
                            <dd className="font-bold">{order.order_id}</dd>
                        </div>
                        <div className="flex justify-between px-4 py-3">
                            <dt className="text-ink-soft">Total charged</dt>
                            <dd className="font-bold tabular-nums">{formatMoney(order.amount)}</dd>
                        </div>
                        {order.discount_code && (
                            <div className="flex justify-between px-4 py-3">
                                <dt className="text-ink-soft">Discount</dt>
                                <dd className="font-mono font-bold">{order.discount_code}</dd>
                            </div>
                        )}
                        {order.time_placed && (
                            <div className="flex justify-between px-4 py-3">
                                <dt className="text-ink-soft">Placed</dt>
                                <dd className="font-medium">
                                    {new Date(order.time_placed).toLocaleString()}
                                </dd>
                            </div>
                        )}
                    </dl>
                )}

                {unprocessed?.length > 0 && (
                    <p className="mt-5 rounded-2xl border border-accent-100 bg-accent-50 px-4 py-3 text-left text-xs leading-relaxed text-accent-600">
                        {unprocessed.length} {unprocessed.length === 1 ? 'item was' : 'items were'} skipped —
                        you can't buy products from your own store.
                    </p>
                )}

                <div className="mt-8 flex flex-wrap justify-center gap-3">
                    <Link
                        to="/account"
                        className="inline-flex h-12 items-center rounded-full border border-line bg-white px-6 text-sm font-semibold text-ink transition-colors hover:border-ink/25"
                    >
                        View my orders
                    </Link>
                    <Link
                        to="/"
                        className="inline-flex h-12 items-center rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors hover:bg-zinc-800"
                    >
                        Back to marketplace
                    </Link>
                </div>
            </div>
        </section>
    )
}

function EmptyCart() {
    return (
        <div className="card mt-8 flex flex-col items-center px-6 py-20 text-center">
            <div className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-7">
                    <path d="M5 7h14l-1 11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 7Z" strokeLinejoin="round" />
                    <path d="M9 8V6a3 3 0 0 1 6 0v2" strokeLinecap="round" />
                </svg>
            </div>
            <h2 className="mt-5 text-lg font-bold">Your cart is empty</h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink-soft">
                Browse the marketplace and add something you like — your cart is
                saved on this device.
            </p>
            <Link
                to="/"
                className="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800"
            >
                Start shopping
            </Link>
        </div>
    )
}
