import { Link } from "react-router-dom";
import Logo from "../../components/logo";
import CopyRight from "../../components/copyright";

export default function PageNotFound() {
    // this page doesn't load the session, so the saved token is the quickest way to tell who is here
    const loggedIn = !!localStorage.getItem('authToken');

    return (
        <div className="flex min-h-[100dvh] flex-col bg-canvas">
            <div className="flex h-16 items-center px-5 sm:px-8">
                <Link to="/" className="rounded-lg" aria-label="OpenMarket home">
                    <Logo />
                </Link>
            </div>

            <main className="flex flex-1 items-center justify-center px-5 py-10">
                <div className="w-full max-w-lg text-center">
                    <p className="font-display text-[6rem] font-bold leading-none tracking-[-0.05em] text-ink sm:text-[8rem]">
                        404
                    </p>

                    <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
                        This page doesn’t exist
                    </h1>
                    <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-ink-soft">
                        The link may be broken, or the page may have been moved. Let’s get
                        you back to something that sells.
                    </p>

                    <div className="mt-8 flex flex-wrap justify-center gap-3">
                        <Link
                            to="/"
                            className="flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors hover:bg-zinc-800"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
                                <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8.5Z" strokeLinejoin="round" />
                            </svg>
                            Back to marketplace
                        </Link>
                        <Link
                            to={loggedIn ? '/account' : '/login'}
                            className="flex h-12 items-center rounded-full border border-line bg-white px-6 text-sm font-semibold transition-colors hover:border-ink/25"
                        >
                            {loggedIn ? 'Your account' : 'Log in'}
                        </Link>
                    </div>
                </div>
            </main>

            <div className="px-5 py-6 text-center text-xs">
                <CopyRight />
            </div>
        </div>
    )
}
