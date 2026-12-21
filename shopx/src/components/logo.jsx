export default function Logo(props) {
    const { size = 'md', mark = false, light = false, className = '' } = props;

    const box = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
    const word = size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base';

    return (
        <div className={`flex flex-row items-center gap-2.5 ${className}`}>
            <LogoMark className={box} light={light} />
            {!mark && (
                <span className={`font-display font-bold tracking-[-0.03em] ${light ? 'text-white' : 'text-ink'} ${word}`}>
                    Open<span className={light ? 'text-brand-300' : 'text-brand-600'}>Market</span>
                </span>
            )}
        </div>
    )
}

export function LogoMark({ className = 'w-9 h-9', light = false }) {
    return (
        <span
            className={`${className} grid place-items-center rounded-[11px] ${light ? 'bg-white text-ink' : 'bg-ink text-white'}`}
            aria-hidden="true"
        >
            <svg viewBox="0 0 24 24" fill="none" className="w-[60%] h-[60%]">
                <path
                    d="M4 7.5h16l-1.3 10.3A2.2 2.2 0 0 1 16.5 20h-9a2.2 2.2 0 0 1-2.2-2.2L4 7.5Z"
                    stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round"
                />
                <path
                    d="M8.8 8.6V6.4a3.2 3.2 0 0 1 6.4 0v2.2"
                    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"
                />
            </svg>
        </span>
    )
}
