import Link from "next/link";
import { notFound } from "next/navigation";
import { parseUuidParam } from "../../../shared/lib/route-params";
import { UnavailableNotice } from "../../../shared/ui/UnavailableNotice";

/** The catalog is not connected yet (Part 3), so a valid id shows the unavailable state. */
export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listingId = parseUuidParam(id);
  if (listingId === null) notFound();
  return (
    <UnavailableNotice
      action={
        <Link href={`/p/${listingId}`} className="button button-primary">
          Retry
        </Link>
      }
    />
  );
}
