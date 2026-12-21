import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import Layout from "../templates/layout";
import ProductCard, { ProductCardSkeleton } from "../../components/product/product";
import { formatPrice } from "../../lib/format";
import { addItem } from "../../redux/slices/cartSlice";
import { api, useApiGet, useDebounced } from "../../lib/api";

const PAGE_SIZE = 24;

const SORTS = [
    { key: 'featured', label: 'Featured' },
    { key: 'price-asc', label: 'Price: low to high' },
    { key: 'price-desc', label: 'Price: high to low' },
    { key: 'name', label: 'Name A–Z' },
];

export default function Home() {
    const stats = useSelector((state) => state.index.stats);
    const [query, setQuery] = useState('');
    const [sort, setSort] = useState('featured');
    const [inStockOnly, setInStockOnly] = useState(false);
    const [extra, setExtra] = useState({ key: null, items: [], next: null });
    const [loadingMore, setLoadingMore] = useState(false);
    const dispatch = useDispatch();

    // Filtering, sorting and paging all happen on the server; page 1 reloads when they change.
    const search = useDebounced(query.trim());
    const params = new URLSearchParams({ page_size: PAGE_SIZE, sort });
    if (search) params.set('q', search);
    if (inStockOnly) params.set('in_stock', '1');
    const path = `products/?${params}`;
    const { data, loading, error } = useApiGet(path);

    // "Load more" pages belong to the current filters only
    const more = extra.key === path ? extra : { items: [], next: null };
    const shown = [...(data?.results ?? []), ...more.items];
    const count = data?.count ?? 0;
    const nextPage = more.items.length ? more.next : data?.next;

    const loadMore = async () => {
        setLoadingMore(true);
        const page = new URL(nextPage).searchParams.get('page');
        const result = await api(`${path}&page=${page}`);
        setLoadingMore(false);
        if (result.ok) {
            setExtra({ key: path, items: [...more.items, ...result.data.results], next: result.data.next });
        }
    };

    return (
        <Layout query={query} onQueryChange={setQuery}>
            <Hero productCount={stats?.products ?? 0} cheapest={stats?.cheapest ?? null} onSearch={setQuery} />

            <section id="browse" className="mx-auto w-full max-w-7xl scroll-mt-20 px-4 pt-16 sm:px-6">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h2 className="text-3xl font-bold sm:text-4xl">
                            {query ? `Results for “${query.trim()}”` : 'Browse the marketplace'}
                        </h2>
                        <p className="mt-1.5 text-sm text-ink-soft">
                            {loading
                                ? 'Loading the latest listings…'
                                : `${count.toLocaleString()} ${count === 1 ? 'product' : 'products'} available right now`}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setInStockOnly(!inStockOnly)}
                            aria-pressed={inStockOnly}
                            className={`h-10 cursor-pointer rounded-full border px-4 text-[13px] font-semibold transition-colors ${
                                inStockOnly
                                    ? 'border-ink bg-ink text-white'
                                    : 'border-line bg-white text-ink-soft hover:border-ink/25 hover:text-ink'
                            }`}
                        >
                            In stock only
                        </button>

                        <div className="relative">
                            <select
                                value={sort}
                                onChange={(e) => setSort(e.target.value)}
                                aria-label="Sort products"
                                className="h-10 cursor-pointer appearance-none rounded-full border border-line bg-white pl-4 pr-9 text-[13px] font-semibold text-ink-soft outline-none transition-colors hover:border-ink/25 focus:border-brand-500 focus:shadow-ring"
                            >
                                {SORTS.map((s) => (
                                    <option key={s.key} value={s.key}>{s.label}</option>
                                ))}
                            </select>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                                className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-faint">
                                <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </div>
                    </div>
                </div>

                {/* Mobile search — the header search is hidden below md */}
                <div className="relative mt-5 md:hidden">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                        className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint">
                        <circle cx="11" cy="11" r="7" />
                        <path d="m20 20-3.5-3.5" strokeLinecap="round" />
                    </svg>
                    <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search products"
                        aria-label="Search products"
                        className="h-11 w-full rounded-full border border-line bg-white pl-10 pr-4 text-sm outline-none transition-colors focus:border-brand-500 focus:shadow-ring"
                    />
                </div>

                <div className="pb-4 pt-8">
                    {error ? (
                        <Notice
                            tone="error"
                            title="We couldn’t load the marketplace"
                            body={`${error} Check that the API is running, then reload the page.`}
                        />
                    ) : loading ? (
                        <ProductGrid>
                            {Array.from({ length: 8 }).map((_, i) => <ProductCardSkeleton key={i} />)}
                        </ProductGrid>
                    ) : shown.length === 0 ? (
                        <EmptyState query={query} onClear={() => { setQuery(''); setInStockOnly(false); }} />
                    ) : (
                        <>
                            <ProductGrid>
                                {shown.map((p) => (
                                    <ProductCard
                                        key={p.id}
                                        product={p}
                                        onAdd={(item) => dispatch(addItem(item))}
                                    />
                                ))}
                            </ProductGrid>

                            {nextPage && (
                                <div className="mt-10 flex flex-col items-center gap-3">
                                    <p className="text-xs text-ink-faint">
                                        Showing {shown.length.toLocaleString()} of {count.toLocaleString()}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={loadMore}
                                        disabled={loadingMore}
                                        className="h-11 cursor-pointer rounded-full border border-line bg-white px-6 text-sm font-semibold transition-colors hover:border-ink/25 disabled:cursor-wait disabled:opacity-60"
                                    >
                                        {loadingMore ? 'Loading…' : 'Load more products'}
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </section>

            <SellerBanner />
        </Layout>
    )
}

function ProductGrid({ children }) {
    return (
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-5 sm:gap-y-10 lg:grid-cols-3 xl:grid-cols-4">
            {children}
        </div>
    )
}

const POPULAR_SEARCHES = ['Smoothie', 'Coffee', 'Juice', 'Tea', 'Water'];

function Hero({ productCount, cheapest, onSearch }) {
    return (
        <section className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 sm:pt-6">
            <div className="grid gap-3 lg:grid-cols-[1.7fr_1fr]">
                <div className="rounded-[28px] bg-ink px-6 py-10 text-white sm:px-12 sm:py-14">
                    <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-white/55">
                        <span className="size-1.5 rounded-full bg-brand-400" />
                        Multi-vendor marketplace
                    </p>

                    <h1 className="mt-5 text-[2.4rem] font-bold leading-[0.95] sm:text-6xl lg:text-7xl">
                        One marketplace,
                        <br />
                        <span className="text-brand-300">every store.</span>
                    </h1>

                    <p className="mt-6 max-w-md text-base leading-relaxed text-white/65 sm:text-lg">
                        Shop from independent businesses in one place, with honest reviews
                        from real customers.
                    </p>

                    <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-4">
                        <a
                            href="#browse"
                            className="flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-ink transition-colors hover:bg-brand-100"
                        >
                            Start shopping
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="size-4">
                                <path d="M5 12h14m-6-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </a>
                    </div>

                    <div className="mt-10 border-t border-white/10 pt-6">
                        <p className="text-xs font-medium text-white/45">Popular searches</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                            {POPULAR_SEARCHES.map((term) => (
                                <a
                                    key={term}
                                    href="#browse"
                                    onClick={() => onSearch(term)}
                                    className="rounded-full border border-white/15 px-3.5 py-1.5 text-[13px] font-medium text-white/80 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white"
                                >
                                    {term}
                                </a>
                            ))}
                        </div>
                    </div>
                </div>

                <dl className="grid grid-cols-3 gap-3 lg:grid-cols-1">
                    <StatTile
                        tone="bg-brand-600 text-white"
                        label="Live listings"
                        value={productCount > 0 ? productCount.toLocaleString() : '—'}
                    />
                    <StatTile
                        tone="bg-[#ffe4cc] text-[#5a2400]"
                        label="Starting at"
                        value={cheapest !== null ? formatPrice(cheapest) : '—'}
                    />
                    <StatTile tone="bg-white text-ink border border-line" label="Seller fees" value="0%" />
                </dl>
            </div>
        </section>
    )
}

function StatTile({ label, value, tone }) {
    return (
        <div className={`flex min-h-28 flex-col justify-between gap-4 rounded-[24px] p-4 sm:min-h-36 sm:p-6 ${tone}`}>
            <dt className="text-[11px] font-semibold leading-tight opacity-75 sm:text-xs sm:uppercase sm:tracking-[0.12em]">{label}</dt>
            <dd className="font-display text-[1.75rem] font-bold leading-none tracking-[-0.04em] sm:text-5xl">{value}</dd>
        </div>
    )
}

function EmptyState({ query, onClear }) {
    return (
        <div className="flex flex-col items-center rounded-[28px] border border-dashed border-line px-6 py-20 text-center">
            <div className="grid size-14 place-items-center rounded-full bg-white text-ink">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-7">
                    <path d="M5 7h14l-1 11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 7Z" strokeLinejoin="round" />
                    <path d="M9 8V6a3 3 0 0 1 6 0v2" strokeLinecap="round" />
                </svg>
            </div>
            <h3 className="mt-5 text-lg font-bold">
                {query ? 'Nothing matched that search' : 'No products listed yet'}
            </h3>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink-soft">
                {query
                    ? 'Try a shorter or different search term, or clear your filters to see everything.'
                    : 'The marketplace is brand new. Be the first to open a store and list something.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
                {query && (
                    <button
                        type="button"
                        onClick={onClear}
                        className="h-11 cursor-pointer rounded-full border border-line bg-white px-5 text-sm font-semibold transition-colors hover:border-ink/25"
                    >
                        Clear filters
                    </button>
                )}
                <Link
                    to="/mystore_admin/create-business"
                    className="flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800"
                >
                    Open a store
                </Link>
            </div>
        </div>
    )
}

function Notice({ tone = 'error', title, body }) {
    const tones = {
        error: 'border-red-200 bg-red-50 text-red-700',
        info: 'border-brand-200 bg-brand-50 text-brand-700',
    };
    return (
        <div className={`rounded-2xl border px-5 py-4 ${tones[tone]}`} role="alert">
            <p className="text-sm font-bold">{title}</p>
            <p className="mt-1 text-sm opacity-90">{body}</p>
        </div>
    )
}

function SellerBanner() {
    const { loading, is_authenticated, storeName } = useSelector((state) => state.index);

    // What the banner offers depends on who is looking: visitors, buyers without a store, or store owners.
    const content = storeName ? {
        title: 'Your store on OpenMarket',
        body: 'Check new orders, update your inventory and get an AI briefing on how sales are going.',
        primary: ['Go to your dashboard', `/mystore_admin/${storeName}/dashboard`],
        secondary: ['View orders', `/mystore_admin/${storeName}/orders`],
    } : {
        title: 'Sell on OpenMarket',
        body: 'Set up your storefront, add your inventory, and track every order from one dashboard. No listing fees while we are in beta.',
        primary: ['Create your store', '/mystore_admin/create-business'],
        secondary: is_authenticated ? null : ['Create an account', '/register'],
    };

    return (
        <section className="mx-auto w-full max-w-7xl px-4 pt-16 sm:px-6">
            <div className="rounded-[28px] bg-brand-600 px-6 py-12 sm:px-12 sm:py-16">
                <div className="max-w-xl">
                    <h2 className="text-3xl font-bold text-white sm:text-4xl">
                        {content.title}
                    </h2>
                    <p className="mt-3 text-sm leading-relaxed text-brand-100 sm:text-base">
                        {content.body}
                    </p>
                    {/* hold the buttons back until we know who is logged in, so they don't flash */}
                    <div className="mt-7 flex min-h-12 flex-wrap gap-3">
                        {!loading && (
                            <>
                                <Link
                                    to={content.primary[1]}
                                    className="flex h-12 items-center rounded-full bg-white px-6 text-sm font-semibold text-ink transition-colors hover:bg-brand-50"
                                >
                                    {content.primary[0]}
                                </Link>
                                {content.secondary && (
                                    <Link
                                        to={content.secondary[1]}
                                        className="flex h-12 items-center rounded-full border border-white/35 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                                    >
                                        {content.secondary[0]}
                                    </Link>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </div>
        </section>
    )
}
