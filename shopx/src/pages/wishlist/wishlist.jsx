import { useState } from "react";
import { Link } from "react-router-dom";
import { useDispatch } from "react-redux";
import Layout from "../templates/layout";
import Button from "../../components/buttons/button";
import ProductCard, { HeartIcon, ProductCardSkeleton } from "../../components/product/product";
import { api, errorMessage, useApiGet } from "../../lib/api";
import { addItem } from "../../redux/slices/cartSlice";

export default function WishlistPage() {
    const dispatch = useDispatch();
    const [page, setPage] = useState(1);
    const { data, loading, error, reload } = useApiGet(`wishlist/?page_size=24&page=${page}`);
    const [removeError, setRemoveError] = useState(null);

    const items = data?.results ?? [];
    const count = data?.count ?? 0;

    const remove = async (product) => {
        setRemoveError(null);
        const result = await api(`wishlist/${product.id}`, { method: 'DELETE' });
        if (!result.ok) return setRemoveError(errorMessage(result, 'Could not remove that item.'));
        // removing the last item on a later page steps back a page
        if (items.length === 1 && page > 1) setPage(page - 1);
        else reload();
    };

    return (
        <Layout login_required={true}>
            <section className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
                <nav className="mb-6 flex items-center gap-2 text-xs font-medium text-ink-faint">
                    <Link to="/" className="transition hover:text-ink">Marketplace</Link>
                    <span>/</span>
                    <span className="text-ink">Wishlist</span>
                </nav>

                <h1 className="text-4xl font-bold sm:text-5xl">Your wishlist</h1>
                <p className="mt-1.5 text-sm text-ink-soft">
                    {loading && !data ? 'Loading…' : `${count.toLocaleString()} saved ${count === 1 ? 'product' : 'products'}`}
                </p>

                {removeError && <p className="mt-4 text-sm font-medium text-red-600">{removeError}</p>}

                <div className="mt-8">
                    {error ? (
                        <div className="card p-6">
                            <p className="text-sm font-medium text-red-700">{error}</p>
                            <button type="button" onClick={reload} className="mt-2 cursor-pointer text-xs font-semibold text-brand-600">
                                Try again
                            </button>
                        </div>
                    ) : loading && !data ? (
                        <Grid>{Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)}</Grid>
                    ) : items.length === 0 ? (
                        <div className="flex flex-col items-center rounded-[28px] border border-dashed border-line px-6 py-20 text-center">
                            <div className="grid size-14 place-items-center rounded-full bg-white text-rose-500">
                                <HeartIcon className="size-7" />
                            </div>
                            <h2 className="mt-5 text-lg font-bold">Nothing saved yet</h2>
                            <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink-soft">
                                Tap “Add to wishlist” on any product to keep it here, even if it’s sold out.
                            </p>
                            <Link to="/" className="mt-6 flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800">
                                Browse the marketplace
                            </Link>
                        </div>
                    ) : (
                        <>
                            <Grid>
                                {items.map((p) => (
                                    <ProductCard key={p.id} product={p} onAdd={(item) => dispatch(addItem(item))} onRemove={remove} />
                                ))}
                            </Grid>
                            {(data?.previous || data?.next) && (
                                <div className="mt-8 flex items-center justify-center gap-3 text-xs text-ink-soft">
                                    <Button text="Previous" variant="secondary" size="sm" block={false} disabled={!data.previous || loading} onClick={() => setPage(page - 1)} />
                                    <span className="tabular-nums">Page {page} of {Math.ceil(count / 24)}</span>
                                    <Button text="Next" variant="secondary" size="sm" block={false} disabled={!data.next || loading} onClick={() => setPage(page + 1)} />
                                </div>
                            )}
                        </>
                    )}
                </div>
            </section>
        </Layout>
    )
}

function Grid({ children }) {
    return <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">{children}</div>;
}
