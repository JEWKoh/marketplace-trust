import Link from "next/link";
import type { CatalogClient } from "../../../shared/lib/marketplace-client";
import { parseSearchParams, searchHref, type RawParams } from "../../../shared/lib/search-params";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { Pagination } from "../../../shared/ui/Pagination";
import { problemView } from "../../../shared/ui/ResultProblem";
import { ProductGrid } from "./ProductGrid";
import { ResultsHeading } from "./ResultsHeading";
import { SearchFilters } from "./SearchFilters";

/** The search page (F-WEB-04). The filters come from the address, so a result can be shared and the back button works. */
export async function SearchView({ client, params }: { client: CatalogClient; params: RawParams }) {
  const parsed = parseSearchParams(params);
  const retry = searchHref(parsed.values, parsed.query.page ?? 1);
  const [found, categories, pictures] = await Promise.all([client.searchListings(parsed.query), client.getCategories(), client.getPictures()]);
  if (found.kind !== "ok") return problemView(found, retry);
  if (categories.kind !== "ok") return problemView(categories, retry);
  if (pictures.kind !== "ok") return problemView(pictures, retry);
  const { items, page, pageSize, total } = found.data;
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Search" }]} />
      <h1>Search results</h1>
      {parsed.ignored ? <p role="note">Some filters were not valid and were ignored.</p> : null}
      <div className="search-layout">
        <SearchFilters values={parsed.values} categories={categories.data.categories} />
        <div>
          <ResultsHeading text={`${total} ${total === 1 ? "result" : "results"}`} focus={parsed.active} />
          {items.length === 0 ? (
            <section aria-labelledby="no-results-title" className="notice">
              <h3 id="no-results-title">No listings found</h3>
              <p>Try a different word or remove a filter.</p>
              <Link href="/search" className="button button-secondary">
                Clear filters
              </Link>
            </section>
          ) : (
            <ProductGrid items={items} pictures={pictures.data.pictures} />
          )}
          <Pagination page={page} pageSize={pageSize} total={total} hrefFor={(number) => searchHref(parsed.values, number)} />
        </div>
      </div>
    </>
  );
}
