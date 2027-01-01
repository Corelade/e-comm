/** Product names are stored casefolded, so display needs re-capitalising. */
export function titleCase(text = '') {
    return text.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function titleise(text = '') {
    return text.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatPrice(value) {
    const n = Number(value ?? 0);
    // Pinned to en-US so the symbol stays "$" rather than the locale's "US$".
    return n.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    });
}

/** Two-letter avatar initials from a user object. */
export function initialsOf(user) {
    const source = user?.username || user?.email || '';
    const letters = source.replace(/[^a-zA-Z]/g, '').slice(0, 2);
    return letters ? letters.toUpperCase() : 'ME';
}

/** Stable small integer from a string, used to pick a product tile colour. */
export function hashOf(text = '') {
    let h = 0;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
    return Math.abs(h);
}

export function formatDate(value, withTime = false) {
    if (!value) return '—';
    const d = new Date(value);
    return withTime
        ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
        : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Prices after a discount can have cents; whole numbers stay clean. */
export function formatMoney(value) {
    const n = Number(value ?? 0);
    return n.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
        maximumFractionDigits: 2,
    });
}

/** "2× Pepsi, 1× Coke" */
export function itemSummary(items = []) {
    return items.map((i) => `${i.quantity}× ${titleCase(i.product)}`).join(', ');
}

/** Badge colours for an order's status, shared by the order list and order page. */
export const STATUS_TONES = {
    Processing: 'bg-accent-50 text-accent-600',
    'Partially shipped': 'bg-brand-50 text-brand-700',
    Shipped: 'bg-brand-50 text-brand-700',
    Delivered: 'bg-emerald-50 text-emerald-700',
};

/** Badge colours for a refund's status, shared by the buyer and seller pages. */
export const REFUND_TONES = {
    Pending: 'bg-accent-50 text-accent-600',
    Accepted: 'bg-emerald-50 text-emerald-700',
    Rejected: 'bg-red-50 text-red-700',
};
