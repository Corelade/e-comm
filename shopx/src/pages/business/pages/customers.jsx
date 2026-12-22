import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { formatDate, formatMoney, initialsOf, titleCase } from "../../../lib/format";
import { StatCard, Badge } from "./dashboard";
import {
    TableCard, Table, TableLoading, TableEmpty, ErrorCard, rowClass, cellClass,
} from "../../../components/admin/table";
import { useStoreData } from "../store_cache";

const COLUMNS = [
    { label: 'Customer' },
    { label: 'Orders', align: 'right' },
    { label: 'Units', align: 'right' },
    { label: 'Spent', align: 'right' },
    { label: 'Last order', align: 'right' },
];

export default function Customers({ query = '' }) {
    const { storeName } = useParams();
    const { data, loading, error, reload } = useStoreData(`admin_store/${storeName}/customers`);
    const customers = useMemo(() => data ?? [], [data]);

    const rows = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return customers.filter((c) =>
            !needle || [c.username, c.email].some((v) => (v ?? '').toLowerCase().includes(needle))
        );
    }, [customers, query]);

    const total = customers.reduce((s, c) => s + c.spent, 0);
    const repeat = customers.filter((c) => c.orders > 1).length;

    if (error) return <ErrorCard message={error} onRetry={reload} />;

    return (
        <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard title="Customers" figure={customers.length.toLocaleString()} note="have bought from you" icon={<PeopleIcon />} />
                <StatCard
                    title="Repeat customers"
                    figure={repeat.toLocaleString()}
                    note={customers.length ? `${Math.round((repeat / customers.length) * 100)}% came back` : ''}
                    tone={repeat ? 'good' : 'default'}
                    icon={<PeopleIcon />}
                />
                <StatCard
                    title="Average spend"
                    figure={formatMoney(customers.length ? total / customers.length : 0)}
                    note="per customer"
                    icon={<PeopleIcon />}
                />
                <StatCard
                    title="Top customer"
                    figure={customers[0] ? formatMoney(customers[0].spent) : '—'}
                    note={customers[0] ? titleCase(customers[0].username) : 'no sales yet'}
                    icon={<PeopleIcon />}
                />
            </div>

            <TableCard
                title="Customers"
                subtitle={loading ? 'Loading…' : `${rows.length} ${rows.length === 1 ? 'customer' : 'customers'}, biggest spenders first`}
            >
                {loading ? (
                    <TableLoading />
                ) : rows.length === 0 ? (
                    <TableEmpty
                        icon={<PeopleIcon />}
                        title={customers.length ? 'No customers match' : 'No customers yet'}
                        text={customers.length
                            ? 'Try a different search term.'
                            : 'Anyone who buys from your store will be listed here.'}
                    />
                ) : (
                    <Table columns={COLUMNS}>
                        {rows.map((c) => (
                            <tr key={c.email} className={rowClass}>
                                <td className={cellClass}>
                                    <div className="flex items-center gap-3">
                                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">
                                            {initialsOf(c)}
                                        </span>
                                        <div className="min-w-0">
                                            <p className="flex items-center gap-2 font-medium">
                                                {titleCase(c.username)}
                                                {c.orders > 1 && <Badge tone="brand">Repeat</Badge>}
                                            </p>
                                            <p className="truncate text-[11px] text-ink-faint">{c.email}</p>
                                        </div>
                                    </div>
                                </td>
                                <td className={`${cellClass} text-right tabular-nums`}>{c.orders}</td>
                                <td className={`${cellClass} text-right tabular-nums`}>{c.units}</td>
                                <td className={`${cellClass} text-right font-semibold tabular-nums`}>{formatMoney(c.spent)}</td>
                                <td className={`${cellClass} whitespace-nowrap text-right text-ink-soft`}>{formatDate(c.last_order)}</td>
                            </tr>
                        ))}
                    </Table>
                )}
            </TableCard>
        </div>
    )
}

function PeopleIcon() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-[18px]">
            <circle cx="9" cy="8" r="3.5" />
            <path d="M3 19.5c.8-3.2 3.2-5 6-5s5.2 1.8 6 5M15.5 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.8c1.8.6 3 2.3 3.5 4.7" strokeLinecap="round" />
        </svg>
    )
}
