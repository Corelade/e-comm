import { useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate, useParams } from "react-router-dom"
import Loader from "../../components/loader/loader";
import { getIndex } from "../../redux/slices/indexSlice";
import { AdminSidebar } from "../../components/navbar/admin_navbar";

const capitalize = (string = '') =>
    string ? string.charAt(0).toUpperCase() + string.slice(1) : '';

export default function BusinessLayout({
    children,
    login_required = true,
    title,
    subtitle,
    search,
    onSearchChange,
    actions = null,
}) {
    const loading = useSelector((state) => state.index.loading)
    const is_authenticated = useSelector((state) => state.index.is_authenticated);
    const user = useSelector((state) => state.index.user);
    const [menuOpen, setMenuOpen] = useState(false);
    const navigate = useNavigate()
    const { pageName } = useParams();
    const dispatch = useDispatch();

    const heading = title ?? capitalize(pageName) ?? 'Dashboard';

    useEffect(() => {
        dispatch(getIndex())
    }, [dispatch])

    useEffect(() => {
        if (login_required && !is_authenticated && !loading) {
            navigate('/login')
        }
    }, [is_authenticated, loading, login_required, navigate])

    useEffect(() => {
        document.body.style.overflow = menuOpen ? 'hidden' : ''
        return () => { document.body.style.overflow = '' }
    }, [menuOpen])

    if (loading) {
        return (
            <div className="relative min-h-[100dvh] bg-canvas">
                <Loader />
            </div>
        )
    }

    return (
        <div className="min-h-[100dvh] bg-canvas">
            <AdminSidebar open={menuOpen} onClose={() => setMenuOpen(false)} />

            <div className="lg:pl-[260px]">
                <header className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur-md backdrop-saturate-150">
                    <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
                        <button
                            type="button"
                            onClick={() => setMenuOpen(true)}
                            aria-label="Open menu"
                            className="grid size-10 cursor-pointer place-items-center rounded-xl text-ink-soft transition hover:bg-zinc-100 lg:hidden"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5">
                                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
                            </svg>
                        </button>

                        <div className="min-w-0 flex-1">
                            <h1 className="truncate text-xl font-bold sm:text-2xl">{heading}</h1>
                            {subtitle && <p className="truncate text-xs text-ink-faint">{subtitle}</p>}
                        </div>

                        {onSearchChange && (
                            <div className="relative hidden w-64 md:block">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint">
                                    <circle cx="11" cy="11" r="7" />
                                    <path d="m20 20-3.5-3.5" strokeLinecap="round" />
                                </svg>
                                <input
                                    value={search ?? ''}
                                    onChange={(e) => onSearchChange(e.target.value)}
                                    placeholder={`Search ${pageName ?? ''}`}
                                    aria-label={`Search ${pageName ?? ''}`}
                                    className="h-10 w-full rounded-xl border border-line bg-zinc-50 pl-10 pr-3 text-sm outline-none transition
                                               placeholder:text-ink-faint hover:border-zinc-300
                                               focus:border-brand-500 focus:bg-white focus:shadow-ring"
                                />
                            </div>
                        )}

                        {actions}

                        <button
                            type="button"
                            aria-label="Notifications"
                            className="grid size-10 cursor-pointer place-items-center rounded-xl text-ink-soft transition hover:bg-zinc-100 hover:text-ink"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.6" stroke="currentColor" className="size-5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
                            </svg>
                        </button>

                        <div className="hidden items-center gap-2 border-l border-line pl-3 sm:flex">
                            <div className="text-right">
                                <p className="max-w-[140px] truncate text-xs font-semibold">
                                    {user?.username ?? 'Store owner'}
                                </p>
                                <p className="text-[11px] text-ink-faint">Owner</p>
                            </div>
                        </div>
                    </div>
                </header>

                <div className="px-4 py-6 sm:px-6 sm:py-8">
                    {children}
                </div>
            </div>
        </div>
    )
}
