"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/client";
import { safeNext } from "@/lib/safe-next";
import { Field } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { Spinner } from "../ui/Spinner";

type Mode = "login" | "register";

export function AuthForm({ mode, next }: { mode: Mode; next?: string }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const clientErrors: Record<string, string> = {};
    if (mode === "register" && (data.name ?? "").trim().length < 2) clientErrors.name = "Enter your full name.";
    if (!/^\S+@\S+\.\S+$/.test(data.email ?? "")) clientErrors.email = "Enter a valid email address.";
    if (mode === "register" && !((data.password ?? "").length >= 8 && /[A-Za-z]/.test(data.password) && /\d/.test(data.password)))
      clientErrors.password = "Use at least 8 characters with a letter and a number.";
    if (mode === "login" && !data.password) clientErrors.password = "Enter your password.";
    setErrors(clientErrors);
    setFormError(null);
    if (Object.keys(clientErrors).length) {
      const first = Object.keys(clientErrors)[0];
      (e.currentTarget.elements.namedItem(first) as HTMLInputElement | null)?.focus();
      return;
    }
    setBusy(true);
    const r = await api<{ user: { role: string } }>(`/api/auth/${mode}`, { method: "POST", body: data });
    if (r.ok) {
      const fallback = r.data.user.role === "admin" ? "/admin" : mode === "register" ? "/book" : "/dashboard";
      window.location.href = safeNext(next, fallback);
      return;
    }
    setBusy(false);
    setErrors(r.error.fields ?? {});
    setFormError(r.error.fields && Object.keys(r.error.fields).length ? null : r.error.message);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError ? (
        <Notice tone="error" live>
          {formError}
        </Notice>
      ) : null}
      {mode === "register" ? <Field label="Full name" name="name" autoComplete="name" required error={errors.name} /> : null}
      <Field label="Email" name="email" type="email" autoComplete="email" required error={errors.email} />
      {mode === "register" ? <Field label="Phone (optional)" name="phone" type="tel" autoComplete="tel" error={errors.phone} hint="Only used by the studio if they need to reach you." /> : null}
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete={mode === "register" ? "new-password" : "current-password"}
        required
        error={errors.password}
        hint={mode === "register" ? "At least 8 characters, with a letter and a number." : undefined}
      />
      <button type="submit" className="btn-primary w-full" disabled={busy}>
        {busy ? <Spinner /> : null}
        {mode === "register" ? (busy ? "Creating account…" : "Create account") : busy ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-center text-sm text-ink-2">
        {mode === "register" ? "Already have an account? " : "New here? "}
        <Link className="font-semibold text-harbor underline" href={`/${mode === "register" ? "login" : "register"}${next ? `?next=${encodeURIComponent(next)}` : ""}`}>
          {mode === "register" ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
