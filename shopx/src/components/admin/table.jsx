import { Skeleton } from "../loader/loader";

/** Card + header + horizontally scrollable table, matching the Products page. */
export function TableCard({ title, subtitle, action, children }) {
    return (
        <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                <div>
                    <h2 className="text-sm font-bold">{title}</h2>
                    {subtitle && <p className="mt-0.5 text-xs text-ink-faint">{subtitle}</p>}
                </div>
                {action}
            </div>
            {children}
        </section>
    )
}

export function Table({ columns, minWidth = 620, children }) {
    return (
        <div className="scroll-slim overflow-x-auto">
            <table className="w-full text-sm" style={{ minWidth }}>
                <thead>
                    <tr className="border-b border-line bg-zinc-50/80">
                        {columns.map((c) => (
                            <th
                                key={c.label}
                                scope="col"
                                className={`px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-ink-faint ${
                                    c.align === 'right' ? 'text-right' : 'text-left'
                                }`}
                            >
                                {c.hidden ? <span className="sr-only">{c.label}</span> : c.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>{children}</tbody>
            </table>
        </div>
    )
}

export const rowClass = 'border-b border-line last:border-0 transition hover:bg-zinc-50/70';
export const cellClass = 'px-5 py-3.5';

export function TableLoading({ rows = 5 }) {
    return (
        <div className="space-y-3 p-5">
            {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-12" />)}
        </div>
    )
}

export function TableEmpty({ icon, title, text }) {
    return (
        <div className="px-6 py-16 text-center">
            {icon && (
                <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                    {icon}
                </div>
            )}
            <h3 className="mt-4 text-base font-bold">{title}</h3>
            {text && <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-soft">{text}</p>}
        </div>
    )
}

export function ErrorCard({ message, onRetry }) {
    return (
        <div className="card border-red-200 bg-red-50 p-5" role="alert">
            <p className="text-sm font-bold text-red-700">{message}</p>
            {onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    className="mt-3 h-10 cursor-pointer rounded-xl border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 transition hover:bg-red-50"
                >
                    Try again
                </button>
            )}
        </div>
    )
}

/** Pill-style segmented control used for filters and date ranges. */
export function Segmented({ options, value, onChange, label }) {
    return (
        <div role="group" aria-label={label} className="inline-flex rounded-xl border border-line bg-zinc-50 p-1">
            {options.map((o) => (
                <button
                    key={o.value}
                    type="button"
                    onClick={() => onChange(o.value)}
                    aria-pressed={value === o.value}
                    className={`h-8 cursor-pointer rounded-lg px-3 text-xs font-semibold transition ${
                        value === o.value ? 'bg-white text-ink shadow-soft' : 'text-ink-soft hover:text-ink'
                    }`}
                >
                    {o.label}
                </button>
            ))}
        </div>
    )
}
