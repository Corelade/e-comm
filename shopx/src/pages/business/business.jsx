import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom"
import BusinessLayout from "./business_layout";
import Dashboard, { Panel, PanelEmpty } from "./pages/dashboard";
import Products from "./pages/products";
import Orders from "./pages/orders";
import Customers from "./pages/customers";
import Reports from "./pages/reports";
import Discounts from "./pages/discounts";
import { titleise } from "../../lib/format";
import './css/business_dashboard.css'

const SEARCHABLE = ['products', 'orders', 'customers'];

export default function BusinessPage() {
    const [loading, setLoading] = useState(true)
    const [business, setBusiness] = useState(null)
    const [products, setProducts] = useState([])
    const [error, setError] = useState(null)
    const [search, setSearch] = useState('')
    const { storeName, pageName } = useParams();
    const navigate = useNavigate()

    const getBusinessPage = useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
            const url = `${import.meta.env.VITE_API_URL}admin_store/${storeName}`;
            const token = localStorage.getItem('authToken')
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'AUTHORIZATION': `Token ${token}`
                }
            })
            const data = await response.json()
            if (response.ok) {
                setBusiness(data)
                setProducts(data.products ?? [])
            } else {
                if (response.status === 403) {
                    navigate('/')
                    return
                }
                setError('We could not load this store.')
            }
        } catch (err) {
            console.log(err)
            setError('Could not reach the server.')
        } finally {
            setLoading(false)
        }
    }, [storeName, navigate])

    useEffect(() => {
        getBusinessPage()
    }, [getBusinessPage])

    useEffect(() => {
        setSearch('')
    }, [pageName])

    const searchable = SEARCHABLE.includes(pageName);

    return (
        <BusinessLayout
            login_required={true}
            subtitle={business?.business_name ? titleise(business.business_name) : storeName}
            search={search}
            onSearchChange={searchable ? setSearch : undefined}
        >
            {error ? (
                <div className="card border-red-200 bg-red-50 p-5" role="alert">
                    <p className="text-sm font-bold text-red-700">{error}</p>
                    <button
                        type="button"
                        onClick={getBusinessPage}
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
                    onCreated={getBusinessPage}
                />
            ) : pageName === 'orders' ? (
                <Orders query={search} />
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
