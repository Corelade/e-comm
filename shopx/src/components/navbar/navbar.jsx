import { Link } from "react-router-dom"
import { useSelector } from "react-redux"
import { useEffect, useState } from "react";
import ProfileIcon from "./profile";
import Logo from "../logo";
import { formatMoney, initialsOf } from "../../lib/format";
import { selectCartCount } from "../../redux/slices/cartSlice";
import './navbar.css';

export default function Navbar({ query = '', onQueryChange }) {
    const is_authenticated = useSelector((state) => state.index.is_authenticated);
    const cartCount = useSelector(selectCartCount);
    const [showSidebar, setShowSidebar] = useState(false);

    const handleShowSidebar = () => setShowSidebar((open) => !open)

    // Lock the page behind the slide-over and let Escape close it.
    useEffect(() => {
        document.body.style.overflow = showSidebar ? 'hidden' : ''
        const onKey = (e) => { if (e.key === 'Escape') setShowSidebar(false) }
        window.addEventListener('keydown', onKey)
        return () => {
            document.body.style.overflow = ''
            window.removeEventListener('keydown', onKey)
        }
    }, [showSidebar])

    return (
        <>
            <header className="app-header">
                <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-3 px-4 sm:px-6">
                    <Link to="/" className="shrink-0 rounded-lg" aria-label="OpenMarket home">
                        <Logo />
                    </Link>

                    {onQueryChange && (
                        <div className="relative mx-auto hidden w-full max-w-md md:block">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint">
                                <circle cx="11" cy="11" r="7" />
                                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
                            </svg>
                            <input
                                value={query}
                                onChange={(e) => onQueryChange(e.target.value)}
                                placeholder="Search products and stores"
                                aria-label="Search products and stores"
                                className="h-10 w-full rounded-full border border-transparent bg-stone-200/50 pl-10 pr-4 text-sm outline-none transition-colors
                                           placeholder:text-ink-soft/70 hover:bg-stone-200/80
                                           focus:border-brand-500 focus:bg-white focus:shadow-ring"
                            />
                        </div>
                    )}

                    <div className={`ml-auto flex items-center gap-1 ${onQueryChange ? 'md:ml-0' : ''}`}>
                        <Link
                            to="/cart"
                            aria-label={`Cart, ${cartCount} item${cartCount === 1 ? '' : 's'}`}
                            className="relative grid size-10 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors hover:bg-stone-200/60 hover:text-ink"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.6" stroke="currentColor" className="size-5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
                            </svg>
                            {cartCount > 0 && (
                                <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white ring-2 ring-canvas">
                                    {cartCount > 99 ? '99+' : cartCount}
                                </span>
                            )}
                        </Link>

                        {!is_authenticated ? (
                            <div className="ml-1 flex items-center gap-2">
                                <Link
                                    to="/login"
                                    className="hidden h-10 items-center rounded-full px-4 text-sm font-semibold text-ink-soft transition-colors hover:bg-stone-200/60 hover:text-ink sm:flex"
                                >
                                    Log in
                                </Link>
                                <Link
                                    to="/register"
                                    className="flex h-10 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800"
                                >
                                    Sign up
                                </Link>
                            </div>
                        ) : (
                            <ProfileIcon handleShowSidebar={handleShowSidebar} />
                        )}
                    </div>
                </div>
            </header>

            <Sidebar handleShowSidebar={handleShowSidebar} showSidebar={showSidebar} />
        </>
    )
}

function Sidebar(props) {
    const { handleShowSidebar, showSidebar } = props;
    const storeName = useSelector((state) => state.index.storeName);
    const user = useSelector((state) => state.index.user);
    const [loggingOut, setLoggingOut] = useState(false);

    const handleLogout = async () => {
        setLoggingOut(true)
        try {
            const url = `${import.meta.env.VITE_API_URL}auth/logout/`;
            const token = localStorage.getItem('authToken')
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'AUTHORIZATION': `Token ${token}`,
                    'Content-Type': 'application/json'
                }
            })
            if (response.ok) {
                localStorage.removeItem('authToken')
                window.location.reload()
            } else {
                console.log('error when logging out')
            }
        } catch (err) {
            console.log(err)
        } finally {
            setLoggingOut(false)
        }
    }

    return (
        <>
            <div
                className={`sidebar-backdrop ${showSidebar ? 'is-open' : ''}`}
                onClick={handleShowSidebar}
                aria-hidden="true"
            />

            <aside
                className={`sidebar ${showSidebar ? 'sidebar_open' : ''}`}
                aria-hidden={!showSidebar}
            >
                <div className="flex h-full flex-col">
                    <div className="flex h-16 items-center justify-between border-b border-line px-4">
                        <span className="text-sm font-bold">Account</span>
                        <button
                            type="button"
                            onClick={handleShowSidebar}
                            aria-label="Close account menu"
                            className="grid size-9 cursor-pointer place-items-center rounded-xl text-ink-soft transition hover:bg-zinc-100 hover:text-ink"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.8" stroke="currentColor" className="size-5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>

                    <div className="flex items-center gap-3 border-b border-line px-4 py-4">
                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">
                            {initialsOf(user)}
                        </span>
                        <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{user?.username ?? 'Signed in'}</p>
                            <p className="truncate text-xs text-ink-faint">{user?.email ?? ''}</p>
                        </div>
                        <span className="ml-auto shrink-0 rounded-lg bg-zinc-50 px-2 py-1 text-xs font-semibold tabular-nums">
                            {formatMoney(user?.account_balance)}
                        </span>
                    </div>

                    <nav className="flex-1 space-y-1 p-3">
                        <Link
                            to={storeName ? `/mystore_admin/${storeName}/dashboard` : '/mystore_admin/create-business'}
                            onClick={handleShowSidebar}
                        >
                            <div className="sidebar-link">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-5">
                                    <path d="M4 9.5 12 4l8 5.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9.5Z" strokeLinejoin="round" />
                                    <path d="M9.5 20v-5.5h5V20" strokeLinejoin="round" />
                                </svg>
                                {storeName ? 'My store' : 'Start selling'}
                            </div>
                        </Link>

                        <Link to="/account" onClick={handleShowSidebar}>
                            <div className="sidebar-link">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-5">
                                    <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-9Z" strokeLinejoin="round" />
                                    <path d="M4 9.5h16M8 15h3" strokeLinecap="round" />
                                </svg>
                                Orders & balance
                            </div>
                        </Link>

                        <Link to="/wishlist" onClick={handleShowSidebar}>
                            <div className="sidebar-link">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-5">
                                    <path d="M21 8.25c0-2.49-2.1-4.5-4.69-4.5-1.93 0-3.6 1.13-4.31 2.73-.72-1.6-2.38-2.73-4.31-2.73C5.1 3.75 3 5.76 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" strokeLinejoin="round" />
                                </svg>
                                Wishlist
                            </div>
                        </Link>

                        <Link to="/cart" onClick={handleShowSidebar}>
                            <div className="sidebar-link">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-5">
                                    <path d="M5 7h14l-1 11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 7Z" strokeLinejoin="round" />
                                    <path d="M9 8V6a3 3 0 0 1 6 0v2" strokeLinecap="round" />
                                </svg>
                                My cart
                            </div>
                        </Link>
                    </nav>

                    <div className="border-t border-line p-3">
                        <div
                            className="sidebar-link text-red-600 hover:bg-red-50 hover:text-red-700"
                            onClick={loggingOut ? undefined : handleLogout}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => { if (e.key === 'Enter') handleLogout() }}
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-5">
                                <path d="M15 17l5-5-5-5" strokeLinecap="round" strokeLinejoin="round" />
                                <path d="M20 12H9M12 20H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h6" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                            {loggingOut ? 'Logging out…' : 'Log out'}
                        </div>
                    </div>
                </div>
            </aside>
        </>
    )
}
