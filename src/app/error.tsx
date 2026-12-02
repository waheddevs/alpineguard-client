"use client";
export default function Error({ reset }: { reset: () => void }) {
  return (
    <main className="empty" role="alert">
      <h1>Something went wrong</h1>
      <p>The dashboard could not render. Try loading it again.</p>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
