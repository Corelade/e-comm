import { Link } from "react-router-dom";
import { Skeleton } from "../loader/loader";
import { formatPrice, hashOf, titleCase } from "../../lib/format";

/* The product model has no image field yet, so each item gets a stable,
   name-derived flat colour tile instead of a stock photo. */
const TILES = [
    'bg-[#e2e8ff] text-[#1d2a80]',
    'bg-[#ffe4cc] text-[#8f3600]',
    'bg-[#d9f1e1] text-[#14532d]',
    'bg-[#fbe0e5] text-[#8a1c32]',
    'bg-[#eee5d3] text-[#5c4318]',
    'bg-[#e8e0fa] text-[#45207a]',
];

/** `onRemove` adds a filled heart to the tile, for the wishlist page. */
export default function ProductCard({ product, onAdd, onRemove }) {
    const { id, name = '', price = 0, quantity = 0, business, rating, review_count = 0 } = product ?? {};
    const label = titleCase(name);
    const soldOut = quantity <= 0;

    return (
        <article className="group relative flex flex-col">
            <ProductTile name={name} className="aspect-[5/4] rounded-[20px] transition-[filter] group-hover:brightness-[0.97]">
                {soldOut && (
                    <span className="absolute left-3 top-3 rounded-full bg-ink px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                        Sold out
                    </span>
                )}
                {onRemove && (
                    <button
                        type="button"
                        onClick={() => onRemove(product)}
                        aria-label={`Remove ${label} from wishlist`}
                        title="Remove from wishlist"
                        className="absolute right-3 top-3 z-10 grid size-9 cursor-pointer place-items-center rounded-full bg-white text-rose-500 transition-colors hover:text-rose-600"
                    >
                        <HeartIcon filled className="size-[18px]" />
                    </button>
                )}
                {!soldOut && (
                    <button
                        type="button"
                        onClick={() => onAdd?.(product)}
                        aria-label={`Add ${label} to cart`}
                        title="Add to cart"
                        className="absolute bottom-3 right-3 z-10 grid size-10 cursor-pointer place-items-center rounded-full bg-ink text-white transition-colors hover:bg-brand-600"
                    >
                        <svg viewBox="0 0 24 24" fill="none" className="size-4" stroke="currentColor" strokeWidth="2.2">
                            <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                        </svg>
                    </button>
                )}
            </ProductTile>

            <div className="mt-3 px-0.5">
                <div className="flex items-start justify-between gap-3">
                    <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink" title={label}>
                        {/* the stretched link makes the whole card open the product page */}
                        <Link to={`/product/${id}`} className="after:absolute after:inset-0 after:content-['']">
                            {label}
                        </Link>
                    </h3>
                    <span className="font-display text-[17px] font-semibold leading-snug tracking-tight text-ink">
                        {formatPrice(price)}
                    </span>
                </div>
                {business && <p className="mt-0.5 truncate text-[13px] text-ink-soft">{titleCase(business)}</p>}
                <Rating value={rating} count={review_count} className="mt-1.5" />
            </div>
        </article>
    )
}

export function HeartIcon({ filled = false, className = 'size-5' }) {
    return (
        <svg viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" className={className}>
            <path d="M21 8.25c0-2.49-2.1-4.5-4.69-4.5-1.93 0-3.6 1.13-4.31 2.73-.72-1.6-2.38-2.73-4.31-2.73C5.1 3.75 3 5.76 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    )
}

/** The product model has no image yet, so this name-coloured tile stands in for one. */
export function ProductTile({ name = '', className = '', textClass = 'text-4xl sm:text-5xl', children }) {
    const tile = TILES[hashOf(name) % TILES.length];
    return (
        <div className={`relative grid place-items-center overflow-hidden ${tile} ${className}`}>
            <span className={`font-display font-bold tracking-[-0.04em] select-none ${textClass}`}>
                {titleCase(name).slice(0, 2) || '??'}
            </span>
            {children}
        </div>
    )
}

/** ★ 4.3 (12), or "No reviews yet". */
export function Rating({ value, count = 0, className = '' }) {
    if (!count) {
        return (
            <p className={`flex items-center text-xs ${className}`} title="No reviews yet">
                <Stars value={0} label="No reviews yet" />
            </p>
        );
    }
    return (
        <p className={`flex items-center gap-1 text-xs ${className}`}>
            <Stars value={value} />
            <span className="font-semibold text-ink">{Number(value).toFixed(1)}</span>
            <span className="text-ink-faint">({count.toLocaleString()})</span>
        </p>
    )
}

export function Stars({ value = 0, size = 'size-3.5', label }) {
    return (
        <span className="flex" role="img" aria-label={label ?? `${Number(value).toFixed(1)} out of 5 stars`}>
            {[1, 2, 3, 4, 5].map((star) => (
                <svg key={star} viewBox="0 0 20 20" className={`${size} ${value >= star - 0.25 ? 'text-amber-400' : 'text-stone-300'}`} fill="currentColor">
                    <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z" />
                </svg>
            ))}
        </span>
    )
}

export function ProductCardSkeleton() {
    return (
        <div>
            <Skeleton className="aspect-[5/4] rounded-[20px]" />
            <div className="mt-3 space-y-2 px-0.5">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-2/5" />
            </div>
        </div>
    )
}
