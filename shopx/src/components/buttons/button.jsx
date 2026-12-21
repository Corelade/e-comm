import Loader from "../loader/loader"

const VARIANTS = {
    primary:
        'bg-ink text-white border-transparent hover:bg-zinc-800 active:bg-black',
    secondary:
        'bg-white text-ink border-line hover:border-ink/25 active:bg-stone-50',
    accent:
        'bg-brand-600 text-white border-transparent hover:bg-brand-700 active:bg-brand-800',
    ghost:
        'bg-transparent text-ink-soft border-transparent hover:bg-zinc-100 hover:text-ink',
    danger:
        'bg-red-600 text-white border-transparent hover:bg-red-700 active:bg-red-800',
}

const SIZES = {
    sm: 'h-9 px-4 text-[13px] gap-1.5',
    md: 'h-11 px-5 text-sm gap-2',
    lg: 'h-12 px-6 text-[15px] gap-2',
}

export default function Button(props) {
    const {
        loading = false,
        disabled = false,
        onClick,
        text,
        children,
        className = '',
        variant = 'primary',
        size = 'md',
        block = true,
        icon = null,
        iconRight = null,
        type = 'button',
    } = props

    const inert = loading || disabled

    return (
        <button
            type={type}
            onClick={inert ? undefined : onClick}
            disabled={inert}
            aria-busy={loading || undefined}
            className={[
                'inline-flex items-center justify-center rounded-full border font-semibold',
                'transition-colors select-none',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500',
                block ? 'w-full' : '',
                SIZES[size] ?? SIZES.md,
                VARIANTS[variant] ?? VARIANTS.primary,
                inert ? 'cursor-not-allowed opacity-45' : 'cursor-pointer',
                className,
            ].join(' ')}
        >
            {loading ? (
                <Loader position="" size={16} tone={variant === 'secondary' || variant === 'ghost' ? 'dark' : 'light'} />
            ) : (
                <>
                    {icon}
                    <span>{text ?? children}</span>
                    {iconRight}
                </>
            )}
        </button>
    )
}
