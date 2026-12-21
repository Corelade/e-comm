import { useSelector } from "react-redux";
import { initialsOf } from "../../lib/format";

export default function ProfileIcon(props) {
    const { handleShowSidebar } = props;
    const user = useSelector((state) => state.index.user);

    return (
        <button
            type="button"
            onClick={handleShowSidebar}
            aria-label="Open account menu"
            className="ml-1 flex cursor-pointer items-center gap-2 rounded-full p-1 pr-2.5 transition-colors hover:bg-stone-200/60"
        >
            <span className="grid size-8 place-items-center rounded-full bg-ink text-[11px] font-bold text-white">
                {initialsOf(user)}
            </span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                className="hidden size-3.5 text-ink-faint sm:block">
                <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        </button>
    )
}
