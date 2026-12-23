import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AuthPage, { AuthCard } from "./auth_template";
import InputField from "../../components/inputs/input";
import Button from "../../components/buttons/button";
import google from '../../assets/google_icon.svg'

export default function Register() {
    const [loading, setLoading] = useState(false);
    const [credentials, setCredentials] = useState({
        'email': '',
        'password': '',
        'confirm_password': '',
        'firstname': '',
        'lastname': '',
    });
    const [disabled, setDisabled] = useState(true);
    const [checked, setChecked] = useState(false);
    // { field, message } from the server; field is null for errors that belong to no single input
    const [serverError, setServerError] = useState(null);
    const [passwordMismatch, setPasswordMismatch] = useState(null);

    const handleTextChange = (e, type) => {
        const val = e.target.value;
        // editing the field the server complained about clears that complaint
        if (serverError?.field === type) setServerError(null);
        setCredentials(
            { ...credentials, [type]: val }
        )
    }

    const fieldError = (field) => serverError?.field === field ? serverError.message : null;

    const handleCheck = (e) => {
        setChecked(e.target.checked);
    }

    const handleRegister = async () => {
        setLoading(true);
        setServerError(null);
        const url = `${import.meta.env.VITE_API_URL}auth/register/`;
        try {
            const response = await fetch(url, {
                method: 'POST',
                body: JSON.stringify(credentials),
                headers: {
                    'Content-Type': 'application/json'
                }
            })
            const data = await response.json();
            if (response.ok) {
                if (response.status == 201) {
                    window.location.href = "login";
                }
            } else {
                console.log('error', data)
                setServerError({ field: data['field'] ?? null, message: data['message'] })
            }
        } catch (err) {
            console.log('register error', err)
            setServerError({ field: null, message: 'Could not reach the server. Please try again.' })
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        const hasEmptyField = Object.values(credentials).some(
            value => value === ''
        );

        const mismatch =
            credentials.confirm_password !== '' &&
            credentials.password !== credentials.confirm_password;

        setPasswordMismatch(mismatch ? 'Passwords do not match' : null)
        setDisabled(hasEmptyField || mismatch || loading || !checked);
    }, [credentials, loading, checked])

    return (
        <AuthPage
            headline="Start selling in minutes."
            blurb="Create one account to shop the whole marketplace — and to open your own storefront whenever you're ready."
        >
            <AuthCard
                title="Create account"
                subtitle="Free to join. No card required."
            >
                <div className="flex flex-col gap-x-4 sm:flex-row">
                    <InputField
                        name="First name"
                        placeholder="Ada"
                        type="text"
                        autoComplete="given-name"
                        loading={loading}
                        value={credentials.firstname}
                        onChange={(e) => handleTextChange(e, 'firstname')}
                        error={fieldError('firstname')}
                        className="w-full"
                    />
                    <InputField
                        name="Last name"
                        placeholder="Lovelace"
                        type="text"
                        autoComplete="family-name"
                        loading={loading}
                        value={credentials.lastname}
                        onChange={(e) => handleTextChange(e, 'lastname')}
                        error={fieldError('lastname')}
                        className="w-full"
                    />
                </div>

                <InputField
                    name="Email"
                    placeholder="name@example.com"
                    type="email"
                    autoComplete="email"
                    loading={loading}
                    value={credentials.email}
                    onChange={(e) => handleTextChange(e, 'email')}
                    error={fieldError('email')}
                />

                <InputField
                    name="Password"
                    placeholder="At least 8 characters"
                    type="password"
                    autoComplete="new-password"
                    loading={loading}
                    value={credentials.password}
                    onChange={(e) => handleTextChange(e, 'password')}
                    error={fieldError('password')}
                    hint="8+ characters with an uppercase letter, a lowercase letter and a number"
                />

                <InputField
                    name="Confirm password"
                    placeholder="Repeat your password"
                    type="password"
                    autoComplete="new-password"
                    loading={loading}
                    value={credentials.confirm_password}
                    onChange={(e) => handleTextChange(e, 'confirm_password')}
                    error={passwordMismatch || fieldError('confirm_password')}
                />

                <label className="my-5 flex cursor-pointer flex-row items-start gap-2.5">
                    <input
                        type="checkbox"
                        onChange={handleCheck}
                        checked={checked}
                        className="mt-0.5 size-4 shrink-0 cursor-pointer accent-brand-600"
                    />
                    <span className="text-xs leading-relaxed text-ink-soft">
                        I agree to the{' '}
                        <Link to="/" className="font-semibold text-brand-600 hover:text-brand-700">Terms of Service</Link>
                        {' '}and{' '}
                        <Link to="/" className="font-semibold text-brand-600 hover:text-brand-700">Privacy Policy</Link>.
                    </span>
                </label>

                {serverError && !serverError.field ? (
                    <p className="mb-3 text-center text-xs font-medium text-red-600">{serverError.message}</p>
                ) : null}

                <Button
                    text="Create account"
                    loading={loading}
                    disabled={disabled}
                    onClick={handleRegister}
                    size="lg"
                />

                <div className="my-6 flex items-center gap-4">
                    <span className="h-px flex-1 bg-line" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">or</span>
                    <span className="h-px flex-1 bg-line" />
                </div>

                <button
                    type="button"
                    className="flex h-12 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-line bg-white text-sm font-semibold shadow-soft transition hover:border-zinc-300 hover:bg-zinc-50"
                >
                    <img src={google} alt="" aria-hidden="true" className="size-5" />
                    Sign up with Google
                </button>

                <p className="mt-7 text-center text-sm text-ink-soft">
                    Already have an account?{' '}
                    <Link to="/login" className="font-bold text-brand-600 transition hover:text-brand-700">
                        Log in
                    </Link>
                </p>
            </AuthCard>
        </AuthPage>
    )
}
