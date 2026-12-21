import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AuthPage, { AuthCard } from "./auth_template";
import InputField from "../../components/inputs/input";
import Button from "../../components/buttons/button";

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [disabled, setDisabled] = useState(true);
    const [errorMessage, setErrorMessage] = useState(null);
    const [emailSent, setEmailSent] = useState(false);

    const handleTextChange = (e) => {
        setEmail(e.target.value);
    }

    useEffect(() => {
        setDisabled(email === '');
    }, [email])

    const handleSubmit = async () => {
        setLoading(true);
        setErrorMessage(null)
        const url = `${import.meta.env.VITE_API_URL}auth/forgot-password/`;
        try {
            const response = await fetch(url, {
                method: 'POST',
                body: JSON.stringify({ email }),
                headers: {
                    'Content-Type': 'application/json'
                }
            });
            const data = await response.json()
            if (response.ok) {
                setEmailSent(true)
            } else {
                console.log('error completing req', data)
                setErrorMessage(data?.email?.[0] ?? 'We could not send that reset link.')
            }
        } catch (err) {
            console.log(err)
            setErrorMessage('Could not reach the server. Please try again.')
        } finally {
            setLoading(false)
        }
    }

    const handleKeyPress = (e) => {
        if (e.key === 'Enter' && !disabled && !loading) handleSubmit()
    }

    return (
        <AuthPage
            headline="Locked out? It happens."
            blurb="We'll email you a secure link so you can set a new password and get straight back to your store."
        >
            <AuthCard
                title={emailSent ? 'Check your inbox' : 'Forgot password?'}
                subtitle={
                    emailSent
                        ? null
                        : 'Enter the email on your account and we will send you a reset link.'
                }
                icon={
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.7" stroke="currentColor" className="size-6">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 10.5V6.75a4.5 4.5 0 1 1 9 0v3.75M3.75 21.75h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H3.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
                    </svg>
                }
            >
                {!emailSent ? (
                    <>
                        <InputField
                            name="Email address"
                            placeholder="name@example.com"
                            type="email"
                            autoComplete="email"
                            loading={loading}
                            value={email}
                            onChange={handleTextChange}
                            onKeyPress={handleKeyPress}
                            error={errorMessage}
                        />

                        <Button
                            text="Send reset link"
                            className="mt-4"
                            size="lg"
                            loading={loading}
                            disabled={disabled}
                            onClick={handleSubmit}
                            iconRight={
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="size-4">
                                    <path d="M5 12h14m-6-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            }
                        />
                    </>
                ) : (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                        <div className="flex items-center gap-2 text-emerald-800">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="size-4">
                                <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                            <h2 className="text-sm font-bold">Reset email sent</h2>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-emerald-900/80">
                            If an account with that email exists, a password reset link is on
                            its way. Check your inbox and follow the instructions.
                        </p>
                    </div>
                )}

                <Link
                    to="/login"
                    className="mt-7 flex flex-row items-center justify-center gap-2 text-sm font-semibold text-brand-600 transition hover:text-brand-700"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor" className="size-4">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5m6 6-6-6 6-6" />
                    </svg>
                    Back to log in
                </Link>
            </AuthCard>
        </AuthPage>
    )
}
