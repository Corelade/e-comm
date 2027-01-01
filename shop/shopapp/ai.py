from django.conf import settings
from openai import OpenAI

from .reports import build_report, build_customers


SYSTEM_PROMPT = (
    "You are a retail analyst helping the owner of an online store. "
    "Answer using only the store data provided. Be concise and practical: short paragraphs "
    "or bullet points, real numbers from the data, and concrete next steps. "
    "Prices are in US dollars. If the data can't answer the question, say so. "
    "Format with short paragraphs, '-' bullet points and **bold** only: no headings or tables."
)

BRIEFING = (
    "Give me a short briefing on my store: what's going well, what needs attention "
    "(stock, slow sellers, revenue trend), and three specific actions for this week."
)


def store_snapshot(business):
    "Plain-text summary of the store for the model to reason over"
    report = build_report(business, days=30)
    products = business.products.filter(deleted=False).order_by("name")
    customers = build_customers(business)[:5]
    discounts = business.discounts.filter(active=True)

    lines = [f"Store: {business.business_name}", "", "Products (name | price | stock):"]
    lines += [f"- {p.name} | ${p.price} | {p.quantity}" for p in products] or ["- none"]

    lines += [
        "",
        "Last 30 days:",
        f"- revenue after refunds ${report['revenue']}, {report['orders']} orders, {report['units']} units, "
        f"{report['customers']} customers, average order ${report['average_order']}",
        "- daily revenue: " + ", ".join(f"{d['day']}=${d['revenue']}" for d in report["daily"]),
        "- top products: "
        + (", ".join(f"{p['name']} ({p['units']} units, ${p['revenue']})" for p in report["top_products"]) or "none"),
        "",
        "Top customers (all time): "
        + (", ".join(f"{c['username']} (${c['spent']}, {c['orders']} orders)" for c in customers) or "none"),
        "Active discount codes: "
        + (", ".join(f"{d.code} ({d.percent}% off)" for d in discounts) or "none"),
    ]
    return "\n".join(lines)


def ask_store_assistant(business, question=""):
    client = OpenAI(api_key=settings.AI_KEY, timeout=60)
    response = client.chat.completions.create(
        model=settings.AI_MODEL,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": f"Store data:\n{store_snapshot(business)}\n\nQuestion: {question or BRIEFING}",
            },
        ],
    )
    return response.choices[0].message.content
