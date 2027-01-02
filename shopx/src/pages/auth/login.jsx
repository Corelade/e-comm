import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Button from "../../components/buttons/button";
import InputField from "../../components/inputs/input";
import AuthPage, { AuthCard } from "./auth_template";
import google from '../../assets/google_icon.svg'
import { useNavigate } from 'react-router-dom'


export default function Login() {
    const [loading, setLoading] = useState(false);
    const [credentials, setCredentials] = useState({
        'email': '',
        'password': ''
    })
    const [disabled, setDisabled] = useState(true);
    const [checked, setChecked] = useState(false);
    const [errorMessage, setErrorMessage] = useState(null)

    const navigate = useNavigate()

    const handleTextChange = (e, type) => {
        const val = e.target.value;
        setCredentials(
            { ...credentials, [type]: val }
        )
    }

    const loginUser = async () => {
        setLoading(true);
        setErrorMessage(null);
        const url = `${import.meta.env.VITE_API_URL}auth/login/`
        try {
            const response = await fetch(url, {
                method: 'POST',
                body: JSON.stringify(credentials),
                headers: {
                    "Content-Type": 'application/json'
                }
            });
            const data = await response.json();
            if (response.ok) {
                localStorage.setItem('authToken', data.token)
                // window.location.href = '/'
                navigate('/')
            } else {
                setErrorMessage(data['message'])
            }
        } catch (err) {
            console.log('login error', err)
            setErrorMessage('Could not reach the server. Please try again.')
        } finally {
            setLoading(false)
        }
    }

    const handleLogin = () => {
        loginUser();
    }

    const handleKeyPress = (e) => {
        if (e.key === 'Enter' && !disabled && !loading) handleLogin()
    }

    useEffect(() => {
        setDisabled(credentials.email === '' || credentials.password === '')
    }, [credentials])

    return (
        <AuthPage
            footer
            headline="Welcome back."
            blurb="Pick up where you left off — your cart, your orders and your store are all waiting."
        >
            <AuthCard
                title="Log in"
                subtitle="Enter your details to access your OpenMarket account."
            >
                <InputField
                    name="Email"
                    placeholder="name@example.com"
                    type="email"
                    autoComplete="email"
                    loading={loading}
                    value={credentials.email}
                    onChange={(e) => handleTextChange(e, 'email')}
                    onKeyPress={handleKeyPress}
                />

                <InputField
                    name="Password"
                    placeholder="Your password"
                    type="password"
                    autoComplete="current-password"
                    loading={loading}
                    value={credentials.password}
                    onChange={(e) => handleTextChange(e, 'password')}
                    onKeyPress={handleKeyPress}
                    error={errorMessage}
                />

                <div className="mb-6 mt-1 flex flex-row items-center justify-between">
                    <label className="flex cursor-pointer select-none flex-row items-center gap-2">
                        <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => setChecked(e.target.checked)}
                            className="size-4 cursor-pointer accent-brand-600"
                        />
                        <span className="text-xs font-medium text-ink-soft">Remember me</span>
                    </label>
                    <Link className="text-xs font-semibold text-brand-600 transition hover:text-brand-700" to="/forgot-password">
                        Forgot password?
                    </Link>
                </div>

                <Button
                    text="Log in"
                    loading={loading}
                    disabled={disabled}
                    onClick={handleLogin}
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
                    Continue with Google
                </button>

                <p className="mt-7 text-center text-sm text-ink-soft">
                    New to OpenMarket?{' '}
                    <Link to="/register" className="font-bold text-brand-600 transition hover:text-brand-700">
                        Create an account
                    </Link>
                </p>
            </AuthCard>
        </AuthPage>
    )
}
