import { useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate, Link } from "react-router-dom";
import Navbar from "../../components/navbar/navbar";
import Logo from "../../components/logo";
import CopyRight from "../../components/copyright";
import { getIndex } from "../../redux/slices/indexSlice";

export default function Layout({
    children,
    login_required = false,
    query,
    onQueryChange,
}) {
    const loading = useSelector((state) => state.index.loading)
    const is_authenticated = useSelector((state) => state.index.is_authenticated);
    const navigate = useNavigate()
    const dispatch = useDispatch();

    useEffect(() => {
        dispatch(getIndex())
    }, [dispatch])

    useEffect(() => {
        if (login_required && !is_authenticated && !loading) {
            navigate('/login')
        }
    }, [is_authenticated, loading, login_required, navigate])

    return (
        <div className="flex min-h-[100dvh] flex-col bg-canvas">
            <Navbar query={query} onQueryChange={onQueryChange} />

            <main className="flex-1">
                {children}
            </main>

            <SiteFooter />
        </div>
    )
}

function SiteFooter() {
    const { is_authenticated, storeName } = useSelector((state) => state.index);

    const sellLinks = storeName
        ? [['Store dashboard', `/mystore_admin/${storeName}/dashboard`], ['Orders', `/mystore_admin/${storeName}/orders`], ['Products', `/mystore_admin/${storeName}/products`]]
        : [['Open a store', '/mystore_admin/create-business'], ['Seller guide', '/'], ['Pricing', '/']];
    const accountLinks = is_authenticated
        ? [['Orders & balance', '/account'], ['Refunds', '/account/refunds'], ['Wishlist', '/wishlist'], ['Cart', '/cart']]
        : [['Log in', '/login'], ['Create account', '/register'], ['Reset password', '/forgot-password']];

    return (
        <footer className="mt-20 bg-ink text-white">
            <div className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6">
                <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
                    <div>
                        <Logo light />
                        <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/55">
                            One marketplace, every store. Independent businesses selling
                            directly to you — no middlemen, no markup games.
                        </p>
                    </div>

                    <FooterColumn
                        title="Shop"
                        links={[['Browse all', '/'], ['New arrivals', '/'], ['Stores', '/']]}
                    />
                    <FooterColumn
                        title="Sell"
                        links={sellLinks}
                    />
                    <FooterColumn
                        title="Account"
                        links={accountLinks}
                    />
                </div>

                <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs sm:flex-row">
                    <CopyRight className="!text-white/40" />
                    <div className="flex items-center gap-5 text-white/40">
                        <Link to="/" className="transition-colors hover:text-white">Privacy</Link>
                        <Link to="/" className="transition-colors hover:text-white">Terms</Link>
                        <Link to="/" className="transition-colors hover:text-white">Support</Link>
                    </div>
                </div>
            </div>
        </footer>
    )
}

function FooterColumn({ title, links }) {
    return (
        <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-white/40">{title}</h4>
            <ul className="mt-3 space-y-2">
                {links.map(([label, to]) => (
                    <li key={label}>
                        <Link to={to} className="text-sm text-white/75 transition-colors hover:text-white">
                            {label}
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    )
}
