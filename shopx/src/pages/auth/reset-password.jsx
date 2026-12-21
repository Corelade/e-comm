import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AuthPage, { AuthCard } from "./auth_template";
import InputField from "../../components/inputs/input";
import Button from "../../components/buttons/button";

export default function ResetPasswordPage() {
    const [credentials, setCredentials] = useState({
        'password': '',
        'confirm_password': ''
    });
    const [loading, setLoading] = useState(false);
    const [disabled, setDisabled] = useState(true);
    const [mismatch, setMismatch] = useState(null);
    const [resetSuccessful, setResetSuccessful] = useState(false)
    const { uid, token } = useParams();
    const navigate = useNavigate();

    useEffect(() => {
        const hasEmptyField = Object.values(credentials).some(
            value => value === ''
        );

        const passwordMismatch =
            credentials.confirm_password !== '' &&
            credentials.password !== credentials.confirm_password;

        setMismatch(passwordMismatch ? 'Passwords do not match' : null)
        setDisabled(passwordMismatch || hasEmptyField);
    }, [credentials])

    const handleTextChange = (e, type) => {
        const val = e.target.value;
        setCredentials(
            { ...credentials, [type]: val }
        )
    }

    const handleSubmit = async () => {
        setLoading(true);
        try {
            const url = `${import.meta.env.VITE_API_URL}auth/reset-password/`;
            const response = await fetch(url, {
                method: 'POST',
                body: JSON.stringify({
                    'password': credentials.password,
                    'confirm_password': credentials.confirm_password,
                    'uid': uid,
                    'token': token
                }),
                headers: {
                    'Content-Type': 'application/json'
                }
            })
            const data = await response.json()
            if (response.ok) {
                setResetSuccessful(true);
            } else {
                console.log(data)
                navigate('/forgot-password')
            }
        } catch (err) {
            console.log('err', err)
        } finally {
            setLoading(false)
        }
    }

    const verifyToken = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({
                uid: uid,
                token: token
            });

            const url = `${import.meta.env.VITE_API_URL}auth/reset-password/?${params}`;
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            })
            const data = await response.json()
            if (!response.ok) {
                console.log(data)
                navigate('/login')
            }
        } catch (err) {
            console.log('err', err)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        verifyToken()
    }, [])

    return (
        <AuthPage
            headline="Set a new password."
            blurb="Choose something you haven't used before. The reset link works once and then expires."
        >
            <AuthCard
                title={resetSuccessful ? 'Password updated' : 'Reset password'}
                subtitle={resetSuccessful ? null : 'Pick a new password for your account.'}
                icon={
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.7" stroke="currentColor" className="size-6">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
                    </svg>
                }
            >
                {!resetSuccessful ? (
                    <>
                        <InputField
                            name="New password"
                            placeholder="At least 8 characters"
                            type="password"
                            autoComplete="new-password"
                            loading={loading}
                            value={credentials.password}
                            onChange={(e) => handleTextChange(e, 'password')}
                        />
                        <InputField
                            name="Confirm password"
                            placeholder="Repeat your new password"
                            type="password"
                            autoComplete="new-password"
                            loading={loading}
                            value={credentials.confirm_password}
                            onChange={(e) => handleTextChange(e, 'confirm_password')}
                            error={mismatch}
                        />
                        <Button
                            text="Update password"
                            className="mt-4"
                            size="lg"
                            loading={loading}
                            disabled={disabled}
                            onClick={handleSubmit}
                        />
                    </>
                ) : (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                        <div className="flex items-center gap-2 text-emerald-800">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="size-4">
                                <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                            <h2 className="text-sm font-bold">Reset successful</h2>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-emerald-900/80">
                            Your password has been reset. Log in with your new credentials.
                        </p>
                    </div>
                )}

                <p className="mt-7 text-center text-sm text-ink-soft">
                    Remember your password?{' '}
                    <Link to="/login" className="font-bold text-brand-600 transition hover:text-brand-700">
                        Log in
                    </Link>
                </p>
            </AuthCard>
        </AuthPage>
    )
}
