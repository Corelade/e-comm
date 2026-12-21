import { useState } from "react";
import { useParams } from "react-router-dom";
import { api, errorMessage } from "../../lib/api";
import Button from "../buttons/button";
import { Skeleton } from "../loader/loader";

const SUGGESTIONS = [
    'What should I restock first?',
    'Which products are selling slowly?',
    'How can I grow revenue this week?',
    'Should I run a discount?',
];

/** AI analyst panel. Each question is answered independently from fresh store data. */
export default function StoreAssistant() {
    const { storeName } = useParams();
    const [question, setQuestion] = useState('');
    const [answers, setAnswers] = useState([]);
    const [asking, setAsking] = useState(null);
    const [error, setError] = useState(null);

    const ask = async (text) => {
        const q = text.trim();
        setAsking(q || 'Store briefing');
        setError(null);
        const result = await api(`admin_store/${storeName}/assistant`, { method: 'POST', body: { question: q } });
        setAsking(null);
        if (result.ok) {
            setAnswers((a) => [{ question: q || 'Store briefing', answer: result.data.answer }, ...a].slice(0, 5));
            setQuestion('');
        } else {
            setError(errorMessage(result, 'The assistant could not answer that.'));
        }
    };

    return (
        <section className="card overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-gradient-to-r from-brand-50 to-white px-5 py-4 sm:px-6">
                <div className="flex items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-600 text-white">
                        <SparkIcon />
                    </span>
                    <div>
                        <h2 className="text-sm font-bold">Store assistant</h2>
                        <p className="mt-0.5 text-xs text-ink-soft">AI answers based on your products, sales and customers</p>
                    </div>
                </div>
                <Button
                    text="Generate briefing"
                    size="sm"
                    block={false}
                    variant="secondary"
                    loading={asking === 'Store briefing'}
                    disabled={!!asking}
                    onClick={() => ask('')}
                />
            </div>

            <div className="space-y-4 p-5 sm:p-6">
                <form
                    className="flex gap-2"
                    onSubmit={(e) => { e.preventDefault(); if (question.trim() && !asking) ask(question); }}
                >
                    <input
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        maxLength={500}
                        placeholder="Ask anything about your store…"
                        aria-label="Ask the store assistant"
                        disabled={!!asking}
                        className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3.5 text-sm outline-none transition
                                   placeholder:text-ink-faint hover:border-zinc-300 focus:border-brand-500 focus:shadow-ring disabled:opacity-60"
                    />
                    <Button text="Ask" type="submit" block={false} size="md" disabled={!question.trim() || !!asking} />
                </form>

                <div className="flex flex-wrap gap-2">
                    {SUGGESTIONS.map((s) => (
                        <button
                            key={s}
                            type="button"
                            disabled={!!asking}
                            onClick={() => ask(s)}
                            className="cursor-pointer rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink-soft transition
                                       hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {s}
                        </button>
                    ))}
                </div>

                {error && (
                    <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-700" role="alert">
                        {error}
                    </p>
                )}

                {asking && (
                    <div className="rounded-xl border border-line p-4" aria-live="polite">
                        <p className="text-xs font-semibold text-ink-faint">{asking}</p>
                        <div className="mt-3 space-y-2">
                            <Skeleton className="h-3.5 w-11/12" />
                            <Skeleton className="h-3.5 w-4/5" />
                            <Skeleton className="h-3.5 w-2/3" />
                        </div>
                    </div>
                )}

                {answers.map((a, i) => (
                    <article key={answers.length - i} className="rounded-xl border border-line p-4">
                        <p className="text-xs font-semibold text-brand-700">{a.question}</p>
                        <FormattedText text={a.answer} />
                    </article>
                ))}
            </div>
        </section>
    )
}

/** Renders the small markdown subset the assistant is asked to use: paragraphs, bullets, **bold**. */
function FormattedText({ text = '' }) {
    const blocks = [];
    for (const raw of text.split('\n')) {
        const line = raw.trim();
        const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)/);
        if (!line) continue;
        if (bullet) {
            const last = blocks[blocks.length - 1];
            if (last?.type === 'list') last.items.push(bullet[1]);
            else blocks.push({ type: 'list', items: [bullet[1]] });
        } else {
            blocks.push({ type: 'p', text: line.replace(/^#+\s*/, '') });
        }
    }

    return (
        <div className="mt-2 space-y-2 text-sm leading-relaxed text-ink">
            {blocks.map((b, i) =>
                b.type === 'list' ? (
                    <ul key={i} className="list-disc space-y-1 pl-5 marker:text-brand-400">
                        {b.items.map((item, j) => <li key={j}><Inline text={item} /></li>)}
                    </ul>
                ) : (
                    <p key={i}><Inline text={b.text} /></p>
                )
            )}
        </div>
    )
}

function Inline({ text }) {
    return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith('**') && part.endsWith('**')
            ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>
            : part
    );
}

function SparkIcon() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-[18px]">
            <path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5l-1.9-5.7-5.6-1.9L10.1 9 12 3.5ZM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" strokeLinejoin="round" />
        </svg>
    )
}
