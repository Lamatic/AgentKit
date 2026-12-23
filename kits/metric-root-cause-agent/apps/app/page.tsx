"use client";

import { useState } from "react";
import { investigate } from "../actions/orchestrate";

export default function Home() {
  const [question, setQuestion] = useState("Why did revenue drop?");
  const [current, setCurrent] = useState("2026-03");
  const [previous, setPrevious] = useState("2026-02");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask() {
    setBusy(true);
    setAnswer("Investigating...");
    try {
      setAnswer(await investigate(question, current, previous));
    } catch {
      setAnswer("Could not reach the app. Is it still running?");
    }
    setBusy(false);
  }

  return (
    <main>
      <h1>Ask why your revenue changed</h1>
      <label>
        Your question
        <textarea rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} />
      </label>
      <label>
        Month to explain <input type="month" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label>
        Compare with <input type="month" value={previous} onChange={(e) => setPrevious(e.target.value)} />
      </label>
      <button onClick={ask} disabled={busy}>Get answer</button>
      <p aria-live="polite">{answer}</p>
    </main>
  );
}
