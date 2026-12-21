import Link from "next/link";
import { MessageForm } from "./MessageForm";

/** Message seller on the product page (F-WEB-12). A visitor with no session is asked to sign in. Community checks the session itself (NF-SEC-03). */
export function MessageSellerSection({ listingId, signedIn }: { listingId: string; signedIn: boolean }) {
  return (
    <section className="message-seller">
      <h2>Message seller</h2>
      {signedIn ? (
        <MessageForm listingId={listingId} />
      ) : (
        <p>
          Sign in to message the seller. <Link href="/sign-in">Sign in</Link>
        </p>
      )}
    </section>
  );
}
