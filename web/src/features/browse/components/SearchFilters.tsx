import type { FilterValues } from "../../../shared/lib/search-params";

type Props = { values: FilterValues; categories: readonly { slug: string; name: string }[] };

/** A plain GET form with an Apply button, so it works without scripting (UIUX.md section 4). */
export function SearchFilters({ values, categories }: Props) {
  return (
    <form role="search" aria-label="Filters" action="/search" method="get" className="filters">
      <div className="field">
        <label htmlFor="filter-q">Search text</label>
        <input id="filter-q" name="q" type="search" maxLength={80} defaultValue={values.q} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="filter-category">Category</label>
        <select id="filter-category" name="category" defaultValue={values.category}>
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category.slug} value={category.slug}>
              {category.name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="filter-min">Minimum price in dollars</label>
        <input id="filter-min" name="minPrice" inputMode="decimal" defaultValue={values.minPrice} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="filter-max">Maximum price in dollars</label>
        <input id="filter-max" name="maxPrice" inputMode="decimal" defaultValue={values.maxPrice} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="filter-sort">Sort by</label>
        <select id="filter-sort" name="sort" defaultValue={values.sort}>
          <option value="newest">Newest</option>
          <option value="price_asc">Price, low to high</option>
          <option value="price_desc">Price, high to low</option>
        </select>
      </div>
      <button type="submit" className="button button-primary">
        Apply
      </button>
    </form>
  );
}
