import { useState } from "react";
import { formatMoney } from "../../lib/format";

/** Round up to 1, 2 or 5 × a power of ten so gridlines land on clean values. */
function niceMax(value) {
    if (value <= 0) return 100;
    const power = 10 ** Math.floor(Math.log10(value));
    const step = [1, 2, 5, 10].find((m) => m * power >= value);
    return step * power;
}

const shortDate = (iso) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/**
 * Daily revenue as thin bars. One series, so no legend: the panel title names it.
 * Each day's full-height column is the hover/focus target; the tooltip shows
 * revenue and order count for that day.
 */
export default function RevenueChart({ daily = [], height = 220 }) {
    const [active, setActive] = useState(null);
    const max = niceMax(Math.max(0, ...daily.map((d) => d.revenue)));
    const ticks = [max, max / 2, 0];
    const labelEvery = Math.max(1, Math.ceil(daily.length / 6));
    const point = active !== null ? daily[active] : null;

    if (daily.length === 0) return null;

    return (
        <div className="flex gap-3" onMouseLeave={() => setActive(null)}>
            {/* y axis */}
            <div className="relative shrink-0 text-right text-[11px] tabular-nums text-ink-faint" style={{ height }}>
                {ticks.map((t, i) => (
                    <span
                        key={t}
                        className="absolute right-0 -translate-y-1/2 whitespace-nowrap"
                        style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}
                    >
                        {formatMoney(t)}
                    </span>
                ))}
                <span className="invisible">{formatMoney(max)}</span>
            </div>

            <div className="min-w-0 flex-1">
                <div className="relative" style={{ height }}>
                    {/* recessive gridlines */}
                    {ticks.map((t, i) => (
                        <div
                            key={t}
                            className={`absolute inset-x-0 border-t ${t === 0 ? 'border-zinc-300' : 'border-dashed border-line'}`}
                            style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}
                        />
                    ))}

                    <div className="absolute inset-0 flex items-end gap-[2px]">
                        {daily.map((d, i) => (
                            <div
                                key={d.day}
                                tabIndex={0}
                                role="img"
                                aria-label={`${shortDate(d.day)}: ${formatMoney(d.revenue)} from ${d.orders} ${d.orders === 1 ? 'order' : 'orders'}`}
                                onMouseEnter={() => setActive(i)}
                                onFocus={() => setActive(i)}
                                onBlur={() => setActive(null)}
                                className="flex h-full flex-1 cursor-default items-end justify-center rounded-sm outline-none focus-visible:bg-brand-50"
                            >
                                <div
                                    className={`w-full max-w-[18px] rounded-t-[4px] transition-colors ${
                                        active === null || active === i ? 'bg-brand-600' : 'bg-brand-300'
                                    }`}
                                    style={{ height: d.revenue > 0 ? `max(2px, ${(d.revenue / max) * 100}%)` : 0 }}
                                />
                            </div>
                        ))}
                    </div>

                    {point && (
                        <div
                            className={`pointer-events-none absolute -top-2 z-10 -translate-y-full rounded-xl border border-line bg-white px-3 py-2 text-xs shadow-lift ${
                                // keep the tooltip inside the card at either end of the chart
                                active < daily.length * 0.15 ? '' : active > daily.length * 0.85 ? '-translate-x-full' : '-translate-x-1/2'
                            }`}
                            style={{ left: `${((active + 0.5) / daily.length) * 100}%` }}
                        >
                            <p className="whitespace-nowrap font-semibold text-ink-soft">{shortDate(point.day)}</p>
                            <p className="mt-0.5 whitespace-nowrap text-sm font-bold tabular-nums text-ink">{formatMoney(point.revenue)}</p>
                            <p className="whitespace-nowrap text-ink-faint">
                                {point.orders} {point.orders === 1 ? 'order' : 'orders'}
                            </p>
                        </div>
                    )}
                </div>

                {/* x axis */}
                <div className="mt-2 flex gap-[2px] text-[11px] text-ink-faint">
                    {daily.map((d, i) => (
                        <span key={d.day} className="relative flex-1">
                            {i % labelEvery === 0 && (
                                <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{shortDate(d.day)}</span>
                            )}
                        </span>
                    ))}
                </div>
                <div className="h-4" />
            </div>
        </div>
    )
}
