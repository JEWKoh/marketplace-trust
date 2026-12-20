import { notFound } from "next/navigation";
import type { CatalogClient } from "../../../shared/lib/marketplace-client";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { Pagination } from "../../../shared/ui/Pagination";
import { problemView } from "../../../shared/ui/ResultProblem";
import { ProductGrid } from "./ProductGrid";

type Props = { client: CatalogClient; slug: string; page?: number };

/** A category page (F-WEB-03). An unknown slug is the not-found page. */
export async function CategoryView({ client, slug, page = 1 }: Props) {
  const retry = `/c/${slug}`;
  const [categories, found, pictures] = await Promise.all([client.getCategories(), client.searchListings({ category: slug, page }), client.getPictures()]);
  if (categories.kind !== "ok") return problemView(categories, retry);
  const category = categories.data.categories.find((candidate) => candidate.slug === slug);
  if (category === undefined) notFound();
  if (found.kind !== "ok") return problemView(found, retry);
  if (pictures.kind !== "ok") return problemView(pictures, retry);
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: category.name }]} />
      <h1>{category.name}</h1>
      {found.data.items.length === 0 ? (
        <section aria-labelledby="empty-title" className="notice">
          <h2 id="empty-title">No listings yet</h2>
          <p>There is nothing in this category right now.</p>
        </section>
      ) : (
        <ProductGrid items={found.data.items} pictures={pictures.data.pictures} />
      )}
      <Pagination page={found.data.page} pageSize={found.data.pageSize} total={found.data.total} hrefFor={(number) => (number === 1 ? retry : `${retry}?page=${number}`)} />
    </>
  );
}
