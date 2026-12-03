"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-3xl font-bold">Something went wrong loading this page</h1>
      <p className="mt-3 text-ink-2">It may be a brief connection problem with the database. Try again.</p>
      <button type="button" className="btn-primary mt-6" onClick={reset}>Try again</button>
    </div>
  );
}
