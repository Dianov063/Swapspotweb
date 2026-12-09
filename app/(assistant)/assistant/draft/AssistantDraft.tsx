"use client";

import { useEffect, useState, type FormEvent } from "react";
import { copy } from "./copy";
import ReviewForm from "./ReviewForm";
import type { Draft, Language, Published, Review } from "./types";

type Screen = "loading" | "missing" | "signIn" | "register" | "verify" | "chooseAccount" | "review";
const claimStorage = "swapspot.assistant.claim";
const draftStorage = "swapspot.assistant.draft";
const keyPattern = /^[A-Za-z0-9_-]{43}$/;
const fieldClass = "mt-1 w-full rounded-xl border border-ink/25 bg-white px-3 py-2 text-base text-ink";
const buttonClass = "rounded-xl bg-green px-5 py-3 font-semibold text-white disabled:opacity-50";
const textButton = "text-left font-semibold text-green underline underline-offset-4 disabled:opacity-50";

class RequestFailure extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code);
  }
}

async function request<T>(action: string, body: Record<string, unknown> = {}) {
  let response: Response;
  try {
    response = await fetch(`/api/assistant/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new RequestFailure("unavailable", 503);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestFailure(data.error, response.status);
  return data as T;
}

export default function AssistantDraft({ language }: { language: Language }) {
  const t = copy[language];
  const [screen, setScreen] = useState<Screen>("loading");
  const [claimKey, setClaimKey] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [account, setAccount] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pilotEmail, setPilotEmail] = useState("");
  const [pilotCode, setPilotCode] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    async function open() {
      const key = new URLSearchParams(window.location.hash.slice(1)).get("claim");
      if (key && keyPattern.test(key)) {
        sessionStorage.setItem(claimStorage, key);
        sessionStorage.removeItem(draftStorage);
      }
      if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);

      const draftId = sessionStorage.getItem(draftStorage);
      const savedKey = sessionStorage.getItem(claimStorage);
      try {
        if (draftId) {
          const existing = await request<Review>("review", { draft_id: draftId });
          if (current) {
            setReview(existing);
            setScreen("review");
          }
          return;
        }
        if (!savedKey) {
          if (current) setScreen("missing");
          return;
        }
        const [preview, signedIn] = await Promise.all([
          request<{ name: string | null; pilot_email?: string }>("preview", { claim_key: savedKey }),
          request<{ email: string }>("session").catch((failure: RequestFailure) => {
            if (failure.status === 401) return null;
            throw failure;
          }),
        ]);
        if (current) {
          setClaimKey(savedKey);
          setName(preview.name || "");
          setPilotEmail(preview.pilot_email || "");
          setAccount(signedIn?.email || "");
          setScreen(signedIn ? "chooseAccount" : "signIn");
        }
      } catch (failure) {
        if (current) {
          setScreen("missing");
          setError(failure instanceof RequestFailure && failure.status === 401
            ? t.signInAgain
            : failure instanceof RequestFailure ? t.errors[failure.code] ?? t.error : t.error);
        }
      }
    }
    void open();
    return () => { current = false; };
  }, [t]);

  function showError(failure: unknown) {
    setError(failure instanceof RequestFailure ? t.errors[failure.code] ?? t.error : t.error);
  }

  async function openDraft() {
    const result = await request<Review>("claim", { claim_key: claimKey });
    sessionStorage.setItem(draftStorage, result.draft_id);
    sessionStorage.removeItem(claimStorage);
    setClaimKey("");
    setReview(result);
    setScreen("review");
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (screen === "register") {
        const registrationEmail = pilotEmail || email;
        const result = await request<{ pilot_code?: string }>("register", {
          claim_key: claimKey, locale: language, email: registrationEmail, password, name,
        });
        setPilotCode(result.pilot_code || "");
        setEmail(registrationEmail);
        setPassword("");
        setScreen("verify");
      } else {
        const action = screen === "verify" ? "verify" : "login";
        const result = await request<{ email: string }>(action, {
          claim_key: claimKey, locale: language, email, ...(action === "verify" ? { code } : { password }),
        });
        setAccount(result.email);
        setPassword("");
        setCode("");
        setPilotCode("");
        setScreen("chooseAccount");
        await openDraft();
      }
    } catch (failure) {
      if (failure instanceof RequestFailure) {
        if (failure.code === "account_exists") setScreen("signIn");
        if (failure.code === "email_unverified") setScreen("verify");
      }
      showError(failure);
    } finally {
      setBusy(false);
    }
  }

  async function doAction(action: "claim" | "logout" | "resend" | "reset") {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (action === "claim") {
        await openDraft();
      } else if (action === "logout") {
        await request("logout");
        setAccount("");
        setScreen("signIn");
      } else {
        const result = await request<{ pilot_code?: string }>(action, { claim_key: claimKey, locale: language, email });
        if (result.pilot_code) setPilotCode(result.pilot_code);
        else setNotice(action === "reset" ? t.resetSent : `${t.emailSent} ${email}`);
      }
    } catch (failure) {
      showError(failure);
    } finally {
      setBusy(false);
    }
  }

  async function publish(draft: Draft) {
    if (busy || !review) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<Published>("publish", {
        draft_id: review.draft_id, revision: review.revision, draft, confirmed: true, locale: language,
      });
      setReview({ ...review, published: result });
    } catch (failure) {
      showError(failure);
    } finally {
      setBusy(false);
    }
  }

  const isAuth = screen === "signIn" || screen === "register" || screen === "verify";
  return (
    <main lang={language} className="min-h-screen bg-cream px-4 py-8 text-ink sm:px-6 sm:py-12">
      <div className="mx-auto grid max-w-3xl gap-6">
        <header className="grid gap-2">
          <span className="text-xl font-bold text-green">SwapSpot</span>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{t.title}</h1>
          {isAuth && <p>{t.intro}</p>}
        </header>
        {screen === "loading" && <p role="status">{t.loading}</p>}
        {screen === "missing" && (
          <section className="grid gap-4">
            <p role={error ? "alert" : undefined}>{error || t.noLink}</p>
            {error && <button type="button" className={textButton} onClick={() => window.location.reload()}>{t.retry}</button>}
          </section>
        )}
        {screen === "chooseAccount" && (
          <section className="grid gap-4 rounded-2xl border border-ink/10 bg-white p-5">
            <p>{t.signedIn} <strong>{account}</strong></p>
            {error && <p role="alert" className="text-red-800">{error}</p>}
            <button type="button" disabled={busy} className={buttonClass} onClick={() => void doAction("claim")}>{t.continue}</button>
            <button type="button" disabled={busy} className={textButton} onClick={() => void doAction("logout")}>{t.switchAccount}</button>
          </section>
        )}
        {isAuth && (
          <form onSubmit={submitAuth} className="grid max-w-lg gap-4 rounded-2xl border border-ink/10 bg-white p-5 sm:p-7">
            {screen === "register" && (
              <label className="text-sm font-semibold">{t.name}
                <input className={fieldClass} autoComplete="name" required maxLength={120} value={name}
                  onChange={(event) => setName(event.target.value)} />
              </label>
            )}
            {screen !== "verify" ? (
              <>
                <label className="text-sm font-semibold">{t.email}
                  <input className={fieldClass} type="email" autoComplete="email" required maxLength={320}
                    value={screen === "register" && pilotEmail ? pilotEmail : email} readOnly={screen === "register" && Boolean(pilotEmail)}
                    onChange={(event) => setEmail(event.target.value)} />
                </label>
                <label className="text-sm font-semibold">{t.password}
                  <input className={fieldClass} type="password" value={password} required minLength={8} maxLength={256}
                    autoComplete={screen === "register" ? "new-password" : "current-password"}
                    onChange={(event) => setPassword(event.target.value)} />
                </label>
              </>
            ) : (
              <>
                {pilotEmail && pilotCode
                  ? <p role="status">{t.pilotCode} <strong className="font-mono">{pilotCode}</strong></p>
                  : <p>{t.emailSent} <strong>{email}</strong></p>}
                <label className="text-sm font-semibold">{t.code}
                  <input className={fieldClass} autoComplete="one-time-code" inputMode="numeric" required pattern="[0-9]{6}"
                    maxLength={6} value={code} onChange={(event) => setCode(event.target.value)} />
                </label>
              </>
            )}
            {error && <p role="alert" className="text-red-800">{error}</p>}
            {notice && <p role="status">{notice}</p>}
            <button type="submit" disabled={busy} className={buttonClass}>
              {screen === "register" ? (pilotEmail ? t.getPilotCode : t.send) : screen === "verify" ? t.verify : t.signIn}
            </button>
            {screen === "verify" ? (
              <button type="button" disabled={busy} className={textButton} onClick={() => void doAction("resend")}>{t.resend}</button>
            ) : (
              <>
                <button type="button" disabled={busy} className={textButton} onClick={() => {
                  setScreen(screen === "register" ? "signIn" : "register");
                  setError("");
                  setNotice("");
                }}>{screen === "register" ? t.signIn : t.create}</button>
                {screen === "signIn" && email && !pilotEmail && (
                  <button type="button" disabled={busy} className={textButton} onClick={() => void doAction("reset")}>{t.reset}</button>
                )}
              </>
            )}
          </form>
        )}
        {screen === "review" && review && (review.published ? (
          <section className="grid gap-4 rounded-2xl border border-ink/10 bg-white p-5" role="status">
            <h2 className="text-xl font-semibold">{t.published}</h2>
            <ul className="grid gap-2">
              {review.published.services.map((service, index) => (
                <li key={`${service.id}-${index}`} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <strong>{service.name}</strong><span>{t.outcomes[service.status]}</span>
                </li>
              ))}
            </ul>
            {review.published.services.some(({ status }) => status !== "already_inactive") && (
              <a className={textButton} href={review.published.profile_url}>{t.openProfile}</a>
            )}
          </section>
        ) : <ReviewForm key={review.draft_id} review={review} t={t} busy={busy} error={error} onPublish={publish} />)}
      </div>
    </main>
  );
}
