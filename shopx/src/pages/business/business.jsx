import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom"
import BusinessLayout from "./business_layout";
import { useStoreData } from "./store_cache";
import { RefreshButton, StoreCacheProvider } from "./store_cache_ui";
import Dashboard, { Panel, PanelEmpty } from "./pages/dashboard";
import Products from "./pages/products";
import Orders from "./pages/orders";
import Refunds from "./pages/refunds";
import Customers from "./pages/customers";
import Reports from "./pages/reports";
import Discounts from "./pages/discounts";
import { titleise } from "../../lib/format";
import './css/business_dashboard.css'

const SEARCHABLE = ['products', 'orders', 'customers'];

export default function BusinessPage() {
    const { storeName } = useParams();
    // keyed so switching to another store starts with an empty cache
    return (
        <StoreCacheProvider key={storeName} storeName={storeName}>
            <StorePage />
        </StoreCacheProvider>
    )
}

function StorePage() {
    const { storeName, pageName } = useParams();
    // the search box belongs to one tab: moving to another tab starts it empty
    const [typed, setTyped] = useState({ page: pageName, text: '' })
    const search = typed.page === pageName ? typed.text : ''
    const setSearch = (text) => setTyped({ page: pageName, text })
    const navigate = useNavigate()

    // only the dashboard and products tabs show the store's products, so only they refresh them
    const store = useStoreData(`admin_store/${storeName}`, {
        refreshable: pageName === 'dashboard' || pageName === 'products',
    });
    const business = store.data;
    const products = business?.products ?? [];
    const loading = store.loading;
    const reloadStore = store.reload;
    const error = store.status === 0 ? 'Could not reach the server.'
        : store.error ? 'We could not load this store.' : null;

    useEffect(() => {
        if (store.status === 403) navigate('/')
    }, [store.status, navigate])

    const searchable = SEARCHABLE.includes(pageName);

    return (
        <BusinessLayout
            login_required={true}
            subtitle={business?.business_name ? titleise(business.business_name) : storeName}
            search={search}
            onSearchChange={searchable ? setSearch : undefined}
            actions={<RefreshButton />}
        >
            {error ? (
                <div className="card border-red-200 bg-red-50 p-5" role="alert">
                    <p className="text-sm font-bold text-red-700">{error}</p>
                    <button
                        type="button"
                        onClick={reloadStore}
                        className="mt-3 h-10 cursor-pointer rounded-xl border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 transition hover:bg-red-50"
                    >
                        Try again
                    </button>
                </div>
            ) : pageName === 'dashboard' ? (
                <Dashboard products={products} loading={loading} />
            ) : pageName === 'products' ? (
                <Products
                    products={products}
                    loading={loading}
                    query={search}
                    onCreated={reloadStore}
                />
            ) : pageName === 'orders' ? (
                <Orders query={search} />
            ) : pageName === 'refunds' ? (
                <Refunds />
            ) : pageName === 'customers' ? (
                <Customers query={search} />
            ) : pageName === 'reports' ? (
                <Reports />
            ) : pageName === 'discounts' ? (
                <Discounts />
            ) : (
                <ComingSoon pageName={pageName} storeName={storeName} />
            )}
        </BusinessLayout>
    )
}

function ComingSoon({ pageName, storeName }) {
    return (
        <Panel
            title={titleise(pageName ?? 'This page')}
            subtitle="Not built yet"
            className="mx-auto max-w-2xl"
        >
            <PanelEmpty
                text={`${titleise(pageName ?? 'This section')} isn't available yet. In the meantime you can manage your catalogue from the Products page.`}
                to={`/mystore_admin/${storeName}/products`}
                cta="Go to products"
            />
        </Panel>
    )
}
