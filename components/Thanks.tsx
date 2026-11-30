"use client";

import { useState } from "react";

const STEPS = [
  { title: "Check your email", text: "We sent your access to the email used at checkout. It arrives within minutes." },
  {
    title: "Check Spam / Promotions",
    text: 'If you don\'t see it, search for "Vireon Protocol" and move it to your inbox.',
  },
  { title: "Save your access", text: "Add our email to your contacts so you receive every update." },
];

const FAQ = [
  {
    q: "I didn't get the email?",
    a: "Check Spam and Promotions. If it hasn't arrived in 30 minutes, reply to this page's support link and we'll resend immediately.",
  },
  {
    q: "Is this a subscription?",
    a: "No. It's a one-time payment. There are no recurring charges.",
  },
  {
    q: "How do I request a refund?",
    a: "Email us at support@vireonmax.com within 30 days and we process it, no questions asked.",
  },
];

export function Thanks() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <main className="ty">
      <div className="ty-wrap">
        <section className="ty-fade ty-card ty-hero">
          <div className="ty-check ty-gold" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 12l5 5L20 7" />
            </svg>
          </div>
          <p className="ty-badge">Purchase confirmed</p>
          <h1>Thank you for your purchase!</h1>
          <p className="ty-sub">Your access has been released. Check your email right now to get into the program.</p>
          <a className="ty-access ty-gold" href="/login">
            Access now
          </a>
        </section>

        <section className="ty-card ty-card-pad">
          {STEPS.map((s, i) => (
            <div className="ty-step" key={s.title}>
              <span className="ty-num ty-gold">{i + 1}</span>
              <div>
                <h2>{s.title}</h2>
                <p>{s.text}</p>
              </div>
            </div>
          ))}
        </section>

        <section className="ty-card ty-card-pad ty-gold-line">
          <h2>Did you see more than one charge on your card?</h2>
          <p className="ty-body">
            That is completely normal and not an error. Besides the main product, you accepted one or more
            complementary exclusive contents during checkout. Each one appears as a separate charge on your statement.
          </p>
          <ul>
            {[
              "Each charge matches an additional material already included in your access.",
              "Charges may show the payment processor's name instead of the product name.",
              "Nothing was charged without your confirmation on the checkout page.",
            ].map((item) => (
              <li key={item}>
                <span className="ty-mark">✔</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="ty-card ty-card-pad">
          <h2>Frequently asked questions</h2>
          <div style={{ marginTop: "12px" }} className="ty-faq">
            {FAQ.map((item, i) => {
              const isOpen = open === i;
              return (
                <button
                  key={item.q}
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : i)}
                >
                  <div className="ty-q">
                    <span>{item.q}</span>
                    <span className="ty-mark">{isOpen ? "−" : "+"}</span>
                  </div>
                  <p className="ty-answer" hidden={!isOpen}>
                    {item.a}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <p className="ty-foot">Need help? support@vireonmax.com · We reply within 24 hours</p>
      </div>
    </main>
  );
}
