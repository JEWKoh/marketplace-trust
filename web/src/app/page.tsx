import Link from "next/link";

export default function HomePage() {
  return (
    <>
      <h1>Welcome to Marketplace Trust</h1>
      <p>Listings are checked by small models and by people.</p>
      <section aria-labelledby="no-listings-title" className="notice">
        <h2 id="no-listings-title">No listings yet</h2>
        <p>The shop has no listings to show right now.</p>
        <Link href="/search" className="button button-primary">
          Go to search
        </Link>
      </section>
    </>
  );
}
