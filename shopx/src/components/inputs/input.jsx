import { useId, useState } from "react";

export default function InputField(props) {
    const [visible, setVisible] = useState(false);
    const autoId = useId();

    const {
        name,
        placeholder,
        type = 'text',
        loading,
        value,
        onChange,
        onKeyPress,
        className = '',
        error = null,
        hint = null,
        icon = null,
        id = autoId,
        autoComplete,
    } = props;

    const isPassword = type === 'password';

    const shell = [
        'flex flex-row items-center gap-2 rounded-xl border bg-white px-3.5',
        'transition-all duration-200',
        error
            ? 'border-red-400 focus-within:border-red-500 focus-within:shadow-[0_0_0_4px_rgba(239,68,68,0.14)]'
            : 'border-line hover:border-zinc-300 focus-within:border-brand-500 focus-within:shadow-ring',
        loading ? 'opacity-60' : '',
        className,
    ].join(' ');

    return (
        <div className="flex flex-col gap-1.5 my-3">
            {name && (
                <label htmlFor={id} className="text-xs font-semibold text-ink-soft">
                    {name}
                </label>
            )}

            <div className={shell}>
                {icon && <span className="text-ink-faint shrink-0">{icon}</span>}

                <input
                    id={id}
                    placeholder={placeholder}
                    className="h-11 w-full min-w-0 bg-transparent text-sm text-ink outline-none placeholder:text-ink-faint disabled:cursor-not-allowed"
                    type={isPassword && !visible ? 'password' : type === 'password' ? 'text' : type}
                    disabled={loading}
                    value={value}
                    onChange={onChange}
                    onKeyDown={onKeyPress}
                    autoComplete={autoComplete}
                    aria-invalid={error ? true : undefined}
                />

                {isPassword && (
                    <button
                        type="button"
                        onClick={() => setVisible(!visible)}
                        aria-label={visible ? 'Hide password' : 'Show password'}
                        className="shrink-0 cursor-pointer rounded-md p-1 text-ink-faint transition hover:bg-zinc-100 hover:text-ink-soft"
                    >
                        {visible ? <EyeOff /> : <Eye />}
                    </button>
                )}
            </div>

            {error ? (
                <p className="flex items-start gap-1.5 text-xs font-medium text-red-600">
                    <svg viewBox="0 0 24 24" fill="none" className="mt-px size-3.5 shrink-0" stroke="currentColor" strokeWidth="2">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 8v4.5M12 16h.01" strokeLinecap="round" />
                    </svg>
                    {error}
                </p>
            ) : hint ? (
                <p className="text-xs text-ink-faint">{hint}</p>
            ) : null}
        </div>
    )
}

function Eye() {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.6" stroke="currentColor" className="size-5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
        </svg>
    )
}

function EyeOff() {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.6" stroke="currentColor" className="size-5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
        </svg>
    )
}
