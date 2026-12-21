import { useEffect, useRef } from "react";

/** Centred popup built on the native <dialog>, so the browser handles Escape,
    focus trapping and the backdrop. Closing (Escape, ✕) calls `onClose`. */
export default function Modal({ open, title, subtitle, onClose, children }) {
    const ref = useRef(null);

    useEffect(() => {
        const dialog = ref.current;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
        // keep the page behind from scrolling while the popup is up
        document.body.style.overflow = open ? 'hidden' : '';
        return () => { document.body.style.overflow = ''; };
    }, [open]);

    return (
        <dialog
            ref={ref}
            onClose={onClose}
            aria-labelledby="modal-title"
            className="m-auto w-[min(560px,calc(100vw-32px))] rounded-[24px] border border-line bg-white p-0 text-ink shadow-lift backdrop:bg-ink/45"
        >
            <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
                <div className="min-w-0">
                    <h2 id="modal-title" className="truncate text-xl font-bold">{title}</h2>
                    {subtitle && <p className="mt-0.5 text-xs text-ink-faint">{subtitle}</p>}
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors hover:bg-stone-100 hover:text-ink"
                >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5">
                        <path d="M6 18 18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </button>
            </div>
            {open && children}
        </dialog>
    )
}
