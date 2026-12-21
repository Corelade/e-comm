import { Link } from "react-router-dom"
import Logo from "../../components/logo"
import CopyRight from "../../components/copyright";

/**
 * Split-screen auth shell: brand panel on the left (lg and up),
 * the form card on the right. `children` is the form.
 */
export default function AuthPage(props) {
    const {
        footer = true,
        children,
        headline = 'One marketplace, every store.',
        blurb = 'Shop from independent businesses, or open your own storefront and start selling in minutes.',
    } = props;

    return (
        <div className="grid min-h-[100dvh] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            <BrandPanel headline={headline} blurb={blurb} />

            <div className="flex min-h-[100dvh] flex-col bg-canvas lg:min-h-0">
                <div className="flex h-16 items-center justify-between px-5 sm:px-8">
                    <Link to="/" className="rounded-lg lg:hidden" aria-label="OpenMarket home">
                        <Logo size="sm" />
                    </Link>
                    <Link
                        to="/"
                        className="ml-auto flex items-center gap-1.5 text-sm font-semibold text-ink-soft transition hover:text-ink"
                    >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
                            <path d="M19 12H5m6 6-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        Back to store
                    </Link>
                </div>

                <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8">
                    <div className="w-full max-w-md">
                        {children}
                    </div>
                </div>

                {footer && (
                    <div className="flex flex-col items-center gap-2 px-5 py-6 text-xs sm:flex-row sm:justify-center sm:gap-4">
                        <CopyRight />
                        <span className="hidden text-line sm:inline">|</span>
                        <div className="flex gap-4 text-ink-faint">
                            <Link to="/" className="transition hover:text-ink">Privacy Policy</Link>
                            <Link to="/" className="transition hover:text-ink">Terms of Service</Link>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}

function BrandPanel({ headline, blurb }) {
    return (
        <aside className="m-3 hidden flex-col rounded-[28px] bg-ink p-12 lg:flex">
            <Link to="/" className="w-fit rounded-lg" aria-label="OpenMarket home">
                <Logo light />
            </Link>

            <div className="mt-auto">
                <h2 className="max-w-md text-5xl font-bold leading-[1] text-white">
                    {headline}
                </h2>
                <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-white/60">
                    {blurb}
                </p>

                <ul className="mt-10 space-y-3.5">
                    {[
                        'List products in minutes',
                        'Track orders and revenue live',
                        'No listing fees during beta',
                    ].map((item) => (
                        <li key={item} className="flex items-center gap-3 text-sm text-white/80">
                            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-brand-600 text-white">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="size-3">
                                    <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            </span>
                            {item}
                        </li>
                    ))}
                </ul>
            </div>
        </aside>
    )
}

/** Shared card + heading used by every auth form. */
export function AuthCard({ title, subtitle, icon = null, children }) {
    return (
        <div className="card p-6 sm:p-8">
            {icon && (
                <div className="mb-5 grid size-12 place-items-center rounded-full bg-brand-50 text-brand-600">
                    {icon}
                </div>
            )}
            <h1 className="text-3xl font-bold">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{subtitle}</p>}
            <div className="mt-6">{children}</div>
        </div>
    )
}
