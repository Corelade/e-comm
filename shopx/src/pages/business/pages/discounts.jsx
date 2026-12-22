import { useState } from "react";
import { useParams } from "react-router-dom";
import { api, errorMessage } from "../../../lib/api";
import { formatDate } from "../../../lib/format";
import { Badge } from "./dashboard";
import InputField from "../../../components/inputs/input";
import Button from "../../../components/buttons/button";
import {
    TableCard, Table, TableLoading, TableEmpty, ErrorCard, rowClass, cellClass,
} from "../../../components/admin/table";
import { useStoreData } from "../store_cache";

const COLUMNS = [
    { label: 'Code' },
    { label: 'Discount', align: 'right' },
    { label: 'Status', align: 'right' },
    { label: 'Created', align: 'right' },
    { label: 'Actions', align: 'right', hidden: true },
];

export default function Discounts() {
    const { storeName } = useParams();
    const { data, loading, error, reload } = useStoreData(`admin_store/${storeName}/discounts`);
    const [showForm, setShowForm] = useState(false);
    const [busy, setBusy] = useState(null);
    const [actionError, setActionError] = useState(null);
    const discounts = data ?? [];

    const run = async (discount, request) => {
        setBusy(discount.id);
        setActionError(null);
        const result = await request;
        if (result.ok) reload();
        else setActionError(errorMessage(result, `Could not update ${discount.code}.`));
        setBusy(null);
    };

    const toggle = (d) =>
        run(d, api(`admin_store/${storeName}/discounts/${d.id}`, { method: 'PATCH', body: { active: !d.active } }));

    const remove = (d) => {
        if (!window.confirm(`Delete the code ${d.code}? Customers won't be able to use it any more.`)) return;
        run(d, api(`admin_store/${storeName}/discounts/${d.id}`, { method: 'DELETE' }));
    };

    if (error) return <ErrorCard message={error} onRetry={reload} />;

    return (
        <div className="space-y-6">
            <p className="max-w-2xl text-sm leading-relaxed text-ink-soft">
                Customers enter a code in their cart to get a percentage off <strong>your</strong> products.
                Items from other stores in the same order aren't discounted.
            </p>

            <TableCard
                title="Discount codes"
                subtitle={loading ? 'Loading…' : `${discounts.filter((d) => d.active).length} active`}
                action={
                    <Button
                        text={showForm ? 'Cancel' : 'New code'}
                        variant={showForm ? 'secondary' : 'primary'}
                        size="sm"
                        block={false}
                        onClick={() => setShowForm(!showForm)}
                    />
                }
            >
                {showForm && (
                    <DiscountForm
                        onDone={() => { setShowForm(false); reload(); }}
                        onCancel={() => setShowForm(false)}
                    />
                )}

                {actionError && (
                    <p className="border-b border-red-200 bg-red-50 px-5 py-2.5 text-xs font-medium text-red-700">{actionError}</p>
                )}

                {loading ? (
                    <TableLoading rows={3} />
                ) : discounts.length === 0 ? (
                    <TableEmpty
                        icon={<TagIcon />}
                        title="No discount codes yet"
                        text="Create a code like SUMMER20 to reward loyal customers or run a promotion."
                    />
                ) : (
                    <Table columns={COLUMNS} minWidth={560}>
                        {discounts.map((d) => (
                            <tr key={d.id} className={`${rowClass} ${d.active ? '' : 'text-ink-faint'}`}>
                                <td className={`${cellClass} font-mono text-sm font-bold tracking-wide`}>{d.code}</td>
                                <td className={`${cellClass} text-right font-semibold tabular-nums`}>{d.percent}% off</td>
                                <td className={`${cellClass} text-right`}>
                                    <Badge tone={d.active ? 'good' : 'neutral'}>{d.active ? 'Active' : 'Paused'}</Badge>
                                </td>
                                <td className={`${cellClass} whitespace-nowrap text-right text-ink-soft`}>{formatDate(d.date_created)}</td>
                                <td className={`${cellClass} text-right`}>
                                    <div className="flex justify-end gap-1">
                                        <Button
                                            text={d.active ? 'Pause' : 'Activate'}
                                            variant="secondary"
                                            size="sm"
                                            block={false}
                                            loading={busy === d.id}
                                            onClick={() => toggle(d)}
                                        />
                                        <Button
                                            text="Delete"
                                            variant="ghost"
                                            size="sm"
                                            block={false}
                                            disabled={busy === d.id}
                                            onClick={() => remove(d)}
                                            className="hover:!bg-red-50 hover:!text-red-600"
                                        />
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </Table>
                )}
            </TableCard>
        </div>
    )
}

function DiscountForm({ onDone, onCancel }) {
    const { storeName } = useParams();
    const [form, setForm] = useState({ code: '', percent: '' });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    const percent = Number(form.percent);
    const invalid = form.code.trim() === '' || !(percent >= 1 && percent <= 90);

    const submit = async () => {
        setSaving(true);
        setError(null);
        const result = await api(`admin_store/${storeName}/discounts`, {
            method: 'POST',
            body: { code: form.code.trim(), percent },
        });
        setSaving(false);
        if (result.ok) onDone?.();
        else setError(errorMessage(result, 'Could not create that code.'));
    };

    return (
        <div className="border-b border-line bg-zinc-50/70 px-5 py-4">
            <div className="grid gap-x-4 sm:grid-cols-2">
                <InputField
                    name="Code"
                    placeholder="e.g. SUMMER20"
                    value={form.code}
                    loading={saving}
                    hint="Letters and numbers only. Codes are unique across the marketplace."
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                />
                <InputField
                    name="Percent off"
                    placeholder="10"
                    type="number"
                    value={form.percent}
                    loading={saving}
                    hint="Between 1 and 90."
                    onChange={(e) => setForm({ ...form, percent: e.target.value })}
                />
            </div>

            {error && <p className="mb-3 text-xs font-medium text-red-600">{error}</p>}

            <div className="flex flex-wrap gap-2">
                <Button text="Create code" size="sm" block={false} loading={saving} disabled={invalid} onClick={submit} />
                <Button text="Cancel" variant="ghost" size="sm" block={false} onClick={onCancel} />
            </div>
        </div>
    )
}

function TagIcon() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-[18px]">
            <path d="M3.5 12.3V5a1.5 1.5 0 0 1 1.5-1.5h7.3a1.5 1.5 0 0 1 1 .44l7.3 7.3a1.5 1.5 0 0 1 0 2.12l-7.3 7.3a1.5 1.5 0 0 1-2.12 0l-7.3-7.3a1.5 1.5 0 0 1-.38-1.06Z" strokeLinejoin="round" />
            <circle cx="8.5" cy="8.5" r="1.5" />
        </svg>
    )
}
