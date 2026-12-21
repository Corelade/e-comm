import './loader.css'

export default function Loader(props) {
    const { position = 'absolute', size = 20, tone = 'dark', label = 'Loading' } = props

    if (position === 'absolute') {
        return (
            <div
                role="status"
                aria-label={label}
                className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-canvas/70 backdrop-blur-[2px]"
            >
                <div className="loader-dots">
                    <span /><span /><span />
                </div>
                <span className="text-xs font-medium tracking-wide text-ink-faint uppercase">{label}</span>
            </div>
        )
    }

    return (
        <span
            role="status"
            aria-label={label}
            className={`loader ${tone === 'light' ? 'text-white' : 'text-brand-600'}`}
            style={{ width: size, height: size, borderWidth: Math.max(2, Math.round(size / 9)) }}
        />
    )
}

export function Skeleton({ className = '' }) {
    return <div className={`skeleton ${className}`} />
}
