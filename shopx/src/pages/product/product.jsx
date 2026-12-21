import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import Layout from "../templates/layout";
import Button from "../../components/buttons/button";
import { Skeleton } from "../../components/loader/loader";
import ProductCard, { HeartIcon, ProductCardSkeleton, ProductTile, Rating, Stars } from "../../components/product/product";
import { api, errorMessage, useApiGet } from "../../lib/api";
import { formatDate, formatPrice, titleCase } from "../../lib/format";
import { addItem, setQuantity } from "../../redux/slices/cartSlice";

const REVIEWS_PAGE = 5;

export default function ProductPage() {
    const { productId } = useParams();
    const { data: product, loading, error, reload } = useApiGet(`products/${productId}/`);

    // opening another product from "More from this store" should start at the top
    useEffect(() => { window.scrollTo(0, 0); }, [productId]);

    return (
        <Layout>
            <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
                <nav className="mb-6 flex min-w-0 items-center gap-2 text-xs font-medium text-ink-faint">
                    <Link to="/" className="shrink-0 transition hover:text-ink">Marketplace</Link>
                    <span>/</span>
                    <span className="truncate text-ink">{product ? titleCase(product.name) : '…'}</span>
                </nav>

                {error ? (
                    <div className="card px-6 py-16 text-center">
                        <h1 className="text-lg font-bold">We couldn’t find that product</h1>
                        <p className="mt-2 text-sm text-ink-soft">{error}</p>
                        <Link to="/" className="mt-5 inline-block text-sm font-semibold text-brand-600 hover:text-brand-700">
                            Back to the marketplace →
                        </Link>
                    </div>
                ) : loading && !product ? (
                    <div className="grid gap-8 md:grid-cols-2">
                        <Skeleton className="aspect-square" />
                        <div className="space-y-4">
                            <Skeleton className="h-4 w-1/3" />
                            <Skeleton className="h-9 w-3/4" />
                            <Skeleton className="h-8 w-1/4" />
                            <Skeleton className="h-24" />
                        </div>
                    </div>
                ) : (
                    <>
                        <Details key={product.id} product={product} />
                        <Reviews key={product.id} product={product} onChanged={reload} />
                        <MoreFromStore product={product} />
                    </>
                )}
            </section>
        </Layout>
    )
}

function Details({ product }) {
    const dispatch = useDispatch();
    const inCart = useSelector((state) => state.cart.items.find((i) => i.id === product.id)?.quantity ?? 0);
    const stock = Number(product.quantity) || 0;
    const soldOut = stock <= 0;

    // the stepper edits this product's quantity in the cart directly; 0 takes it out
    const setInCart = (n) => {
        const quantity = Math.max(0, Math.min(n, stock));
        if (inCart === 0 && quantity > 0) dispatch(addItem(product));
        dispatch(setQuantity({ id: product.id, quantity }));
    };

    return (
        <div className="grid items-start gap-8 md:grid-cols-2 lg:gap-12">
            <ProductTile name={product.name} className="aspect-square rounded-[28px]" textClass="text-7xl sm:text-8xl" />

            <div>
                <p className="text-sm font-semibold text-brand-600">{titleCase(product.business)}</p>
                <h1 className="mt-1 text-4xl font-bold sm:text-5xl">{titleCase(product.name)}</h1>
                <a href="#reviews" className="mt-3 inline-block rounded-md transition hover:opacity-80">
                    <Rating value={product.rating} count={product.review_count} className="text-sm" />
                </a>

                <p className="mt-6 font-display text-4xl font-bold tracking-[-0.04em]">{formatPrice(product.price)}</p>
                {!soldOut && (
                    <p className={`mt-1 text-sm font-medium ${stock <= 5 ? 'text-accent-600' : 'text-emerald-700'}`}>
                        {stock <= 5 ? `Only ${stock} left` : 'In stock'}
                    </p>
                )}

                <div className="mt-6">
                    <p className="text-xs font-semibold text-ink-soft">{soldOut ? 'Availability' : 'Quantity in cart'}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                        {soldOut ? (
                            <span className="flex h-12 items-center rounded-full bg-stone-200/70 px-6 text-sm font-semibold text-ink-soft">
                                Sold out
                            </span>
                        ) : (
                            <QuantityInput value={inCart} max={stock} onChange={setInCart} />
                        )}
                        <WishlistButton product={product} />
                        {inCart > 0 && (
                            <Link to="/cart" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
                                View cart →
                            </Link>
                        )}
                    </div>
                    {soldOut ? (
                        <p className="mt-2 text-xs text-ink-faint">Save it to your wishlist to find it again when it’s back.</p>
                    ) : inCart >= stock && (
                        <p className="mt-2 text-xs text-ink-faint">That’s all the stock this store has.</p>
                    )}
                </div>

                <div className="mt-8 border-t border-line pt-6">
                    <h2 className="text-sm font-bold">Description</h2>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">
                        {product.description || 'The seller hasn’t added a description yet.'}
                    </p>
                </div>
            </div>
        </div>
    )
}

function WishlistButton({ product }) {
    const navigate = useNavigate();
    const loggedIn = useSelector((state) => state.index.is_authenticated);
    // starts from the server's answer, then follows the user's clicks
    const [saved, setSaved] = useState(product.in_wishlist);
    const [busy, setBusy] = useState(false);

    const toggle = async () => {
        if (!loggedIn) return navigate('/login');
        setBusy(true);
        const result = saved
            ? await api(`wishlist/${product.id}`, { method: 'DELETE' })
            : await api('wishlist/', { method: 'POST', body: { product: product.id } });
        setBusy(false);
        if (result.ok) setSaved(!saved);
    };

    return (
        <button
            type="button"
            onClick={toggle}
            disabled={busy}
            aria-pressed={saved}
            className={`flex h-12 cursor-pointer items-center gap-2 rounded-full border px-5 text-sm font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 ${
                saved
                    ? 'border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100'
                    : 'border-line bg-white text-ink-soft hover:border-ink/25 hover:text-ink'
            }`}
        >
            <HeartIcon filled={saved} />
            {saved ? 'In your wishlist' : 'Add to wishlist'}
        </button>
    )
}

function QuantityInput({ value, max, onChange }) {
    // what's being typed; null when the box just mirrors the cart
    const [draft, setDraft] = useState(null);

    const type = (raw) => {
        const digits = raw.replace(/\D/g, '');
        setDraft(digits);
        // an empty box is mid-edit, so wait for a number before touching the cart
        if (digits !== '') {
            const n = Math.min(Number(digits), max);
            onChange(n);
            if (n !== Number(digits)) setDraft(String(n));
        }
    };

    const stepClass = (disabled) => `grid size-12 place-items-center transition ${
        disabled ? 'cursor-not-allowed text-ink-faint/50' : 'cursor-pointer text-ink-soft hover:bg-stone-100 hover:text-ink'
    }`;

    return (
        <div className="flex h-12 items-center overflow-hidden rounded-full border border-line bg-white focus-within:border-brand-500 focus-within:shadow-ring">
            <button
                type="button"
                onClick={() => { setDraft(null); onChange(value - 1); }}
                disabled={value <= 0}
                aria-label="Decrease quantity"
                className={stepClass(value <= 0)}
            >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="size-4">
                    <path d="M5 12h14" strokeLinecap="round" />
                </svg>
            </button>
            <input
                type="text"
                inputMode="numeric"
                value={draft ?? String(value)}
                onChange={(e) => type(e.target.value)}
                onBlur={() => setDraft(null)}
                onFocus={(e) => e.target.select()}
                aria-label="Quantity in cart"
                className="h-full w-12 bg-transparent text-center text-base font-semibold tabular-nums outline-none"
            />
            <button
                type="button"
                onClick={() => { setDraft(null); onChange(value + 1); }}
                disabled={value >= max}
                aria-label="Increase quantity"
                className={stepClass(value >= max)}
            >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="size-4">
                    <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                </svg>
            </button>
        </div>
    )
}

function Reviews({ product, onChanged }) {
    const path = `products/${product.id}/reviews?page_size=${REVIEWS_PAGE}`;
    const { data, loading, reload } = useApiGet(path);
    const [extra, setExtra] = useState({ key: null, items: [], next: null });
    const [loadingMore, setLoadingMore] = useState(false);

    // "Show more" pages belong to the current first page only; a new review resets them
    const more = extra.key === data ? extra : { items: [], next: null };
    const shown = [...(data?.results ?? []), ...more.items];
    const nextPage = more.items.length ? more.next : data?.next;

    const loadMore = async () => {
        setLoadingMore(true);
        const page = new URL(nextPage).searchParams.get('page');
        const result = await api(`${path}&page=${page}`);
        setLoadingMore(false);
        if (result.ok) setExtra({ key: data, items: [...more.items, ...result.data.results], next: result.data.next });
    };

    const breakdown = product.rating_breakdown ?? {};
    const total = product.review_count || 0;

    return (
        <section id="reviews" className="mt-14 scroll-mt-24 border-t border-line pt-10">
            <h2 className="text-3xl font-bold">Customer reviews</h2>

            <div className="mt-6 grid items-start gap-8 lg:grid-cols-[280px_1fr]">
                <div className="space-y-6">
                    <div className="card p-5">
                        {total ? (
                            <>
                                <div className="flex items-center gap-3">
                                    <span className="font-display text-5xl font-bold tracking-[-0.04em]">{Number(product.rating).toFixed(1)}</span>
                                    <div>
                                        <Stars value={product.rating} size="size-4" />
                                        <p className="mt-0.5 text-xs text-ink-faint">
                                            {total.toLocaleString()} {total === 1 ? 'review' : 'reviews'}
                                        </p>
                                    </div>
                                </div>
                                <ul className="mt-4 space-y-1.5">
                                    {[5, 4, 3, 2, 1].map((star) => {
                                        const n = breakdown[star] ?? 0;
                                        return (
                                            <li key={star} className="flex items-center gap-2 text-xs text-ink-soft">
                                                <span className="w-9 shrink-0 tabular-nums">{star} star</span>
                                                <span className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100">
                                                    <span className="block h-full rounded-full bg-ink" style={{ width: `${(n / total) * 100}%` }} />
                                                </span>
                                                <span className="w-7 shrink-0 text-right tabular-nums text-ink-faint">{n}</span>
                                            </li>
                                        )
                                    })}
                                </ul>
                            </>
                        ) : (
                            <p className="text-sm text-ink-soft">No reviews yet.</p>
                        )}
                    </div>

                    <ReviewForm product={product} onSaved={() => { onChanged(); reload(); }} />
                </div>

                <div>
                    {loading && !data ? (
                        <div className="space-y-3">
                            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
                        </div>
                    ) : shown.length === 0 ? (
                        <p className="card px-5 py-10 text-center text-sm text-ink-soft">
                            Be the first to share what you thought of this product.
                        </p>
                    ) : (
                        <>
                            <ul className="card divide-y divide-line">
                                {shown.map((r) => (
                                    <li key={r.id} className="px-5 py-4">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <Stars value={r.rating} />
                                                <span className="text-sm font-semibold">{r.user}</span>
                                            </div>
                                            <span className="text-xs text-ink-faint">{formatDate(r.date_created)}</span>
                                        </div>
                                        {r.comment && <p className="mt-2 text-sm leading-relaxed text-ink-soft">{r.comment}</p>}
                                    </li>
                                ))}
                            </ul>
                            {nextPage && (
                                <div className="mt-4 flex justify-center">
                                    <Button text="Show more reviews" variant="secondary" size="sm" block={false} loading={loadingMore} onClick={loadMore} />
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </section>
    )
}

function ReviewForm({ product, onSaved }) {
    const mine = product.my_review;
    const [rating, setRating] = useState(mine?.rating ?? 0);
    const [comment, setComment] = useState(mine?.comment ?? '');
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null);

    if (!product.can_review) {
        return product.review_note ? (
            <p className="text-xs leading-relaxed text-ink-faint">
                {product.review_note}{' '}
                {product.review_note.startsWith('Log in') && (
                    <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">Log in</Link>
                )}
            </p>
        ) : null;
    }

    const submit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setMessage(null);
        const result = await api(`products/${product.id}/reviews`, { method: 'POST', body: { rating, comment: comment.trim() } });
        setSaving(false);
        if (result.ok) {
            setMessage({ ok: true, text: mine ? 'Your review has been updated.' : 'Thanks for your review!' });
            onSaved();
        } else {
            setMessage({ ok: false, text: errorMessage(result, 'Could not save your review.') });
        }
    };

    return (
        <form onSubmit={submit} className="card p-5">
            <h3 className="text-sm font-bold">{mine ? 'Update your review' : 'Write a review'}</h3>

            <div className="mt-3 flex gap-1" role="radiogroup" aria-label="Your rating">
                {[1, 2, 3, 4, 5].map((star) => (
                    <button
                        key={star}
                        type="button"
                        role="radio"
                        aria-checked={rating === star}
                        aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                        onClick={() => setRating(star)}
                        className="cursor-pointer rounded-md p-0.5 transition hover:scale-110"
                    >
                        <svg viewBox="0 0 20 20" fill="currentColor" className={`size-7 ${rating >= star ? 'text-amber-400' : 'text-zinc-200'}`}>
                            <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z" />
                        </svg>
                    </button>
                ))}
            </div>

            <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={1000}
                rows={4}
                placeholder="What did you like or dislike? (optional)"
                aria-label="Your review"
                className="mt-3 w-full resize-y rounded-2xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none transition
                           placeholder:text-ink-faint focus:border-brand-500 focus:shadow-ring"
            />

            {message && (
                <p className={`mt-2 text-xs font-medium ${message.ok ? 'text-emerald-700' : 'text-red-600'}`} role="status">
                    {message.text}
                </p>
            )}

            <Button
                text={mine ? 'Update review' : 'Post review'}
                type="submit"
                size="sm"
                className="mt-3"
                loading={saving}
                disabled={rating === 0}
            />
        </form>
    )
}

function MoreFromStore({ product }) {
    const dispatch = useDispatch();
    const params = new URLSearchParams({ store: product.business, exclude: product.id, page_size: 4, sort: 'featured' });
    const { data, loading } = useApiGet(`products/?${params}`);
    const items = data?.results ?? [];

    if (!loading && items.length === 0) return null;

    return (
        <section className="mt-14 border-t border-line pt-10">
            <h2 className="text-3xl font-bold">More from {titleCase(product.business)}</h2>
            <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-5 lg:grid-cols-4">
                {loading
                    ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)
                    : items.map((p) => <ProductCard key={p.id} product={p} onAdd={(item) => dispatch(addItem(item))} />)}
            </div>
        </section>
    )
}
