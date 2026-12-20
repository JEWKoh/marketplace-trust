import Link from "next/link";

export default function NotFound() {
  return (
    <section className="notice">
      <h1>We could not find that page.</h1>
      <p>It may have moved, or you may not be allowed to see it.</p>
      <div className="actions">
        <Link href="/" className="button button-primary">
          Home
        </Link>
        <Link href="/search" className="button button-secondary">
          Search
        </Link>
      </div>
    </section>
  );
}
