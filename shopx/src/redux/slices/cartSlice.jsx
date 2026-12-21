import { createSlice } from "@reduxjs/toolkit";

const STORAGE_KEY = 'openmarket.cart';

/* The cart lives in localStorage so it survives reloads. There is no
   server-side cart endpoint — only `products/place-order` at checkout. */
function loadCart() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function persist(items) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
        /* private mode / blocked storage — the cart just won't survive a reload */
    }
}

export const cartSlice = createSlice({
    name: 'cart',
    initialState: {
        items: loadCart(),
    },
    reducers: {
        addItem: (state, action) => {
            const { id, name, price, quantity: stock } = action.payload;
            const existing = state.items.find((i) => i.id === id);
            const max = Number(stock) || 0;

            if (existing) {
                existing.quantity = Math.min(existing.quantity + 1, max);
            } else if (max > 0) {
                state.items.push({ id, name, price, quantity: 1 });
            }
            persist(state.items);
        },
        setQuantity: (state, action) => {
            const { id, quantity } = action.payload;
            const item = state.items.find((i) => i.id === id);
            if (!item) return;

            if (quantity <= 0) {
                state.items = state.items.filter((i) => i.id !== id);
            } else {
                item.quantity = quantity;
            }
            persist(state.items);
        },
        removeItem: (state, action) => {
            state.items = state.items.filter((i) => i.id !== action.payload);
            persist(state.items);
        },
        clearCart: (state) => {
            state.items = [];
            persist(state.items);
        },
    },
});

export const { addItem, setQuantity, removeItem, clearCart } = cartSlice.actions;

/** Total units in the cart, for the header badge. */
export const selectCartCount = (state) => state.cart.items.length;
export default cartSlice.reducer;
