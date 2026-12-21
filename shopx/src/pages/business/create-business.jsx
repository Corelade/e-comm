import { useDispatch, useSelector } from "react-redux";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import InputField from "../../components/inputs/input";
import Button from "../../components/buttons/button";
import AuthPage from "../auth/auth_template";
import { getIndex } from "../../redux/slices/indexSlice";

const STEPS = [
    { num: '1', name: 'Business details' },
    { num: '2', name: 'Verification' },
    { num: '3', name: 'Payment' },
];

export default function CreateBusinessPage() {
    const [businessName, setBusinessName] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const dispatch = useDispatch()
    const storeName = useSelector((state) => state.index.storeName);
    const is_authenticated = useSelector((state) => state.index.is_authenticated);
    const indexLoading = useSelector((state) => state.index.loading);
    const navigate = useNavigate()

    useEffect(() => {
        dispatch(getIndex())
    }, [dispatch])

    useEffect(() => {
        if (storeName) {
            navigate(`/mystore_admin/${storeName}/dashboard`)
        }
    }, [storeName, navigate])

    useEffect(() => {
        if (!indexLoading && !is_authenticated) {
            navigate('/login')
        }
    }, [indexLoading, is_authenticated, navigate])

    const handleNameChange = (e) => {
        setBusinessName(e.target.value)
        setError(null)
    }

    const createBusiness = async () => {
        setLoading(true)
        setError(null)
        const url = `${import.meta.env.VITE_API_URL}create-business/`
        const token = `Token ${localStorage.getItem('authToken')}`

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token
                },
                body: JSON.stringify({
                    'business_name': businessName.trim()
                })
            })
            const data = await response.json()
            if (response.ok) {
                dispatch(getIndex())
            } else {
                setError(
                    data?.detail ??
                    data?.business_name?.[0] ??
                    'We could not create that store.'
                )
            }
        } catch (err) {
            console.log(err)
            setError('Could not reach the server. Please try again.')
        } finally {
            setLoading(false)
        }
    }

    const handleKeyPress = (e) => {
        if (e.key === 'Enter' && businessName.trim() && !loading) createBusiness()
    }

    const slug = businessName.trim().toLowerCase().replace(/\s+/g, '-');

    return (
        <AuthPage
            footer={false}
            headline="Your storefront, live today."
            blurb="Name your business, list your products, and start taking orders from everyone browsing OpenMarket."
        >
            <div className="card overflow-hidden shadow-card">
                <ol className="flex items-center gap-2 border-b border-line bg-zinc-50/80 px-5 py-5 sm:px-7">
                    {STEPS.map((step, i) => (
                        <li key={step.num} className="flex flex-1 items-center gap-2 last:flex-none">
                            <Step {...step} active={i === 0} />
                            {i < STEPS.length - 1 && <span className="h-px flex-1 bg-line" />}
                        </li>
                    ))}
                </ol>

                <div className="p-6 sm:p-7">
                    <h1 className="text-3xl font-bold">Set up your business profile</h1>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                        Tell us about your brand to start selling here. You can change this later.
                    </p>

                    <div className="mt-6">
                        <InputField
                            name="Business name"
                            placeholder="e.g. Harbour Roasters"
                            type="text"
                            value={businessName}
                            loading={loading}
                            onChange={handleNameChange}
                            onKeyPress={handleKeyPress}
                            error={error}
                            hint={
                                slug
                                    ? `Your store will live at openmarket.com/${slug}`
                                    : 'This is the name customers will see on your listings.'
                            }
                        />

                        <Button
                            text="Create my store"
                            className="mt-4"
                            size="lg"
                            loading={loading}
                            disabled={businessName.trim() === ''}
                            onClick={createBusiness}
                            iconRight={
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="size-4">
                                    <path d="M5 12h14m-6-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            }
                        />

                        <p className="mt-4 text-xs leading-relaxed text-ink-faint">
                            Verification and payouts are set up after your store is created —
                            you can start listing products right away.
                        </p>
                    </div>
                </div>
            </div>
        </AuthPage>
    )
}

function Step({ num, name, active }) {
    return (
        <div className="flex shrink-0 flex-col items-center gap-1.5">
            <span
                className={`grid size-8 place-items-center rounded-full text-xs font-bold transition ${
                    active
                        ? 'bg-brand-600 text-white'
                        : 'bg-zinc-200 text-ink-faint'
                }`}
            >
                {num}
            </span>
            <span className={`text-[11px] font-medium ${active ? 'text-ink' : 'text-ink-faint'}`}>
                {name}
            </span>
        </div>
    )
}
