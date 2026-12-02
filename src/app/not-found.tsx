import Link from "next/link";
export default function NotFound() {
  return (
    <main className="empty">
      <h1>Page not found</h1>
      <p>This route is not part of your workspace.</p>
      <Link className="button primary" href="/overview">
        Return to overview
      </Link>
    </main>
  );
}
