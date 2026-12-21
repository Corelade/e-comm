import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { formatPrice, titleCase } from "../../../lib/format";
import { StatCard, Badge } from "./dashboard";
import InputField from "../../../components/inputs/input";
import Button from "../../../components/buttons/button";
import { Skeleton } from "../../../components/loader/loader";
import { api, errorMessage } from "../../../lib/api";
import Modal from "../../../components/admin/modal";

const COLUMNS = [
    { key: 'name', label: 'Product', align: 'left' },
    { key: 'price', label: 'Price', align: 'right' },
    { key: 'quantity', label: 'Stock', align: 'right' },
    { key: 'value', label: 'Value', align: 'right' },
    { key: 'status', label: 'Status', align: 'right' },
];

const emptyForm = { name: '', price: '', quantity: '', description: '' };

export default function Products({ products = [], loading = false, query = '', onCreated }) {
    const { storeName } = useParams();
    const [sort, setSort] = useState({ key: 'name', dir: 'asc' });
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [deleteError, setDeleteError] = useState(null);

    const live = useMemo(() => products.filter((p) => !p.deleted), [products]);

    const rows = useMemo(() => {
        const needle = query.trim().toLowerCase();
        const list = live
            .filter((p) => !needle || (p.name ?? '').toLowerCase().includes(needle))
            .map((p) => ({
                ...p,
                value: (Number(p.price) || 0) * (Number(p.quantity) || 0),
            }));

        const dir = sort.dir === 'asc' ? 1 : -1;
        list.sort((a, b) => {
            if (sort.key === 'name') return (a.name ?? '').localeCompare(b.name ?? '') * dir;
            if (sort.key === 'status') return ((a.quantity || 0) - (b.quantity || 0)) * dir;
            return ((Number(a[sort.key]) || 0) - (Number(b[sort.key]) || 0)) * dir;
        });
        return list;
    }, [live, query, sort]);

    const units = live.reduce((s, p) => s + (Number(p.quantity) || 0), 0);
    const value = live.reduce((s, p) => s + (Number(p.price) || 0) * (Number(p.quantity) || 0), 0);
    const empty = live.filter((p) => (Number(p.quantity) || 0) <= 0).length;

    const deleteProduct = async (p) => {
        if (!window.confirm(`Delete ${titleCase(p.name)}? It will be removed from the marketplace.`)) return;
        setDeleting(p.id);
        setDeleteError(null);
        const result = await api(`admin_store/${storeName}/${p.id}`, { method: 'DELETE' });
        setDeleting(null);
        if (result.ok) {
            if (editing?.id === p.id) setEditing(null);
            onCreated?.();
        } else {
            setDeleteError(errorMessage(result, `Could not delete ${titleCase(p.name)}.`));
        }
    };

    const toggleSort = (key) =>
        setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));

    return (
        <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    title="Total products"
                    figure={live.length.toLocaleString()}
                    note={query ? `${rows.length} matching your search` : ''}
                    icon={<CubeIcon />}
                />
                <StatCard title="Units in stock" figure={units.toLocaleString()} note="" icon={<CubeIcon />} />
                <StatCard title="Catalogue value" figure={formatPrice(value)} note="" icon={<CubeIcon />} />
                <StatCard
                    title="Out of stock"
                    figure={empty.toLocaleString()}
                    note={empty ? 'needs restocking' : ''}
                    tone={empty ? 'warn' : 'good'}
                    icon={<CubeIcon />}
                />
            </div>

            <section className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                    <div>
                        <h2 className="text-sm font-bold">Product database</h2>
                        <p className="mt-0.5 text-xs text-ink-faint">
                            {loading ? 'Loading…' : `${rows.length} ${rows.length === 1 ? 'item' : 'items'}`}
                        </p>
                    </div>
                    <Button
                        text={showForm ? 'Cancel' : 'Add product'}
                        variant={showForm ? 'secondary' : 'primary'}
                        size="sm"
                        block={false}
                        onClick={() => { setEditing(null); setShowForm(!showForm); }}
                        icon={
                            !showForm ? (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="size-3.5">
                                    <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                                </svg>
                            ) : null
                        }
                    />
                </div>

                {showForm && (
                    <ProductForm
                        onDone={() => { setShowForm(false); onCreated?.(); }}
                        onCancel={() => setShowForm(false)}
                    />
                )}

                <Modal
                    open={editing !== null}
                    title={editing ? `Edit ${titleCase(editing.name)}` : ''}
                    subtitle="Changes show on the marketplace as soon as you save."
                    onClose={() => setEditing(null)}
                >
                    {editing && (
                        <ProductForm
                            key={editing.id}
                            product={editing}
                            inModal
                            onDone={() => { setEditing(null); onCreated?.(); }}
                            onCancel={() => setEditing(null)}
                        />
                    )}
                </Modal>

                {deleteError && (
                    <p className="border-b border-red-200 bg-red-50 px-5 py-2.5 text-xs font-medium text-red-700">{deleteError}</p>
                )}

                {loading ? (
                    <div className="space-y-3 p-5">
                        {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
                    </div>
                ) : rows.length === 0 ? (
                    <div className="px-6 py-16 text-center">
                        <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                            <CubeIcon />
                        </div>
                        <h3 className="mt-4 text-base font-bold">
                            {query ? 'No products matched that search' : 'Your catalogue is empty'}
                        </h3>
                        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-soft">
                            {query
                                ? 'Try a different search term.'
                                : 'Add your first product and it will appear on the marketplace straight away.'}
                        </p>
                        {!query && (
                            <div className="mt-6 flex justify-center">
                                <Button
                                    text="Add product"
                                    size="md"
                                    block={false}
                                    onClick={() => { setEditing(null); setShowForm(true); }}
                                />
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="scroll-slim overflow-x-auto">
                        <table className="w-full min-w-[620px] text-sm">
                            <thead>
                                <tr className="border-b border-line bg-zinc-50/80">
                                    {COLUMNS.map((c) => (
                                        <th
                                            key={c.key}
                                            scope="col"
                                            className={`px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-ink-faint ${
                                                c.align === 'right' ? 'text-right' : 'text-left'
                                            }`}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => toggleSort(c.key)}
                                                className={`inline-flex cursor-pointer items-center gap-1 transition hover:text-ink ${
                                                    sort.key === c.key ? 'text-ink' : ''
                                                }`}
                                            >
                                                {c.label}
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
                                                    className={`size-2.5 transition ${
                                                        sort.key === c.key
                                                            ? sort.dir === 'asc' ? 'rotate-180 opacity-100' : 'opacity-100'
                                                            : 'opacity-0'
                                                    }`}>
                                                    <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                                                </svg>
                                            </button>
                                        </th>
                                    ))}
                                    <th scope="col" className="px-5 py-3"><span className="sr-only">Actions</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((p) => {
                                    const qty = Number(p.quantity) || 0;
                                    return (
                                        <tr key={p.id} className="border-b border-line last:border-0 transition hover:bg-zinc-50/70">
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center gap-3">
                                                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-brand-100 to-brand-300 text-[11px] font-bold text-brand-800">
                                                        {titleCase(p.name).slice(0, 2)}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <p className="truncate font-medium" title={titleCase(p.name)}>
                                                            {titleCase(p.name)}
                                                        </p>
                                                        {/* <p className="text-[11px] text-ink-faint">ID #{p.id}</p> */}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-medium tabular-nums">{formatPrice(p.price)}</td>
                                            <td className="px-5 py-3.5 text-right tabular-nums">{qty.toLocaleString()}</td>
                                            <td className="px-5 py-3.5 text-right font-semibold tabular-nums">{formatPrice(p.value)}</td>
                                            <td className="px-5 py-3.5 text-right">
                                                <Badge tone={qty <= 0 ? 'danger' : qty <= 5 ? 'warn' : 'good'}>
                                                    {qty <= 0 ? 'Out of stock' : qty <= 5 ? 'Low stock' : 'In stock'}
                                                </Badge>
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-3.5 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => { setShowForm(false); setEditing(p); }}
                                                    aria-label={`Edit ${titleCase(p.name)}`}
                                                    className={`cursor-pointer rounded-md p-1.5 transition hover:bg-zinc-100 hover:text-ink ${
                                                        editing?.id === p.id ? 'bg-brand-50 text-brand-600' : 'text-ink-faint'
                                                    }`}
                                                >
                                                    <PencilIcon />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => deleteProduct(p)}
                                                    disabled={deleting === p.id}
                                                    aria-label={`Delete ${titleCase(p.name)}`}
                                                    className="cursor-pointer rounded-md p-1.5 text-ink-faint transition hover:bg-red-50 hover:text-red-600 disabled:cursor-wait disabled:opacity-50"
                                                >
                                                    <TrashIcon />
                                                </button>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    )
}

function ProductForm({ product = null, inModal = false, onDone, onCancel }) {
    const { storeName } = useParams();
    const isEdit = product !== null;
    const [form, setForm] = useState(
        isEdit
            ? { name: titleCase(product.name), price: String(product.price), quantity: String(product.quantity), description: product.description ?? '' }
            : emptyForm
    );
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    // The API rejects any payload whose name already exists in the store (including
    // the product's own name), so updates only send the fields that actually changed.
    const changes = {};
    if (isEdit) {
        if (form.name.trim().toLowerCase() !== (product.name ?? '').toLowerCase()) changes.name = form.name.trim();
        if (Number(form.price) !== Number(product.price)) changes.price = Number(form.price);
        if (Number(form.quantity) !== Number(product.quantity)) changes.quantity = Number(form.quantity);
        if (form.description.trim() !== (product.description ?? '')) changes.description = form.description.trim();
    }

    const invalid =
        form.name.trim() === '' || form.price === '' || form.quantity === '' ||
        (isEdit && Object.keys(changes).length === 0);

    const submit = async () => {
        setSaving(true);
        setError(null);
        try {
            const base = `${import.meta.env.VITE_API_URL}admin_store/${storeName}`;
            const url = isEdit ? `${base}/${product.id}` : `${base}/create-product`;
            const response = await fetch(url, {
                method: isEdit ? 'PATCH' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Token ${localStorage.getItem('authToken')}`,
                },
                body: JSON.stringify(isEdit ? changes : {
                    name: form.name.trim(),
                    price: Number(form.price),
                    quantity: Number(form.quantity),
                    description: form.description.trim(),
                }),
            });
            const data = await response.json();
            if (response.ok) {
                setForm(emptyForm);
                onDone?.();
            } else {
                setError(
                    data?.detail ?? data?.name?.[0] ?? data?.price?.[0] ?? data?.quantity?.[0] ??
                    'Could not save that product.'
                );
            }
        } catch (err) {
            console.log(err);
            setError('Could not reach the server. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className={inModal ? 'px-6 pb-6 pt-2' : 'border-b border-line bg-zinc-50/70 px-5 py-4'}>
            {/* in the popup the name gets its own row; inline it shares one with price and quantity */}
            <div className={`grid gap-x-4 ${inModal ? 'sm:grid-cols-2 sm:[&>*:first-child]:col-span-2' : 'sm:grid-cols-3'}`}>
                <InputField
                    name="Product name"
                    placeholder="e.g. Cold brew concentrate"
                    value={form.name}
                    loading={saving}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                <InputField
                    name="Price"
                    placeholder="0"
                    type="number"
                    value={form.price}
                    loading={saving}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
                <InputField
                    name="Quantity"
                    placeholder="0"
                    type="number"
                    value={form.quantity}
                    loading={saving}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                />
            </div>

            <label className="mb-4 block">
                <span className="mb-1.5 block text-xs font-semibold text-ink-soft">Description</span>
                <textarea
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    disabled={saving}
                    maxLength={2000}
                    rows={inModal ? 5 : 3}
                    placeholder="What makes this product worth buying? Shown on the product page."
                    className="w-full resize-y rounded-2xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none transition
                               placeholder:text-ink-faint focus:border-brand-500 focus:shadow-ring disabled:opacity-60"
                />
            </label>

            {error && <p className="mb-3 text-xs font-medium text-red-600">{error}</p>}

            <div className={`flex flex-wrap gap-2 ${inModal ? 'flex-row-reverse border-t border-line pt-5' : ''}`}>
                <Button
                    text={isEdit ? 'Save changes' : 'Save product'}
                    size="sm"
                    block={false}
                    loading={saving}
                    disabled={invalid}
                    onClick={submit}
                />
                <Button text="Cancel" variant={inModal ? 'secondary' : 'ghost'} size="sm" block={false} onClick={onCancel} />
            </div>
        </div>
    )
}

function TrashIcon() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4">
            <path d="M5 7h14M10 7V5.5A1.5 1.5 0 0 1 11.5 4h1A1.5 1.5 0 0 1 14 5.5V7m-7 0 .8 11.1A2 2 0 0 0 9.8 20h4.4a2 2 0 0 0 2-1.9L17 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    )
}

function PencilIcon() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4">
            <path d="m16.86 4.49 2.65 2.65M18.2 3.15a1.87 1.87 0 0 1 2.65 2.65L7.5 19.15 3.75 20.25l1.1-3.75L18.2 3.15Z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    )
}

function CubeIcon() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-[18px]">
            <path d="M20.25 7.5 12 3 3.75 7.5m16.5 0L12 12m8.25-4.5v9L12 21m0-9L3.75 7.5M12 12v9M3.75 7.5v9L12 21" strokeLinejoin="round" />
        </svg>
    )
}
