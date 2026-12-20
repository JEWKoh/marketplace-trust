import Link from "next/link";
import type { CatalogClient } from "../../../shared/lib/marketplace-client";
import { problemView } from "../../../shared/ui/ResultProblem";
import { ProductGrid } from "./ProductGrid";

/** The home page (F-WEB-03). A server component: the data is fetched here and nowhere in the browser (NF-ST-05). */
export async function HomeView({ client }: { client: CatalogClient }) {
  const [feed, categories, pictures] = await Promise.all([client.getHomeFeed(), client.getCategories(), client.getPictures()]);
  if (feed.kind !== "ok") return problemView(feed, "/");
  if (categories.kind !== "ok") return problemView(categories, "/");
  if (pictures.kind !== "ok") return problemView(pictures, "/");
  return (
    <>
      <h1>Welcome to Marketplace Trust</h1>
      <p>Listings are checked by small models and by people.</p>
      <nav aria-label="Categories" className="category-tiles">
        <ul>
          {categories.data.categories.map((category) => (
            <li key={category.slug}>
              <Link href={`/c/${category.slug}`} className="button button-secondary">
                {category.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <h2>New arrivals</h2>
      <ProductGrid items={feed.data.items} pictures={pictures.data.pictures} />
    </>
  );
}
