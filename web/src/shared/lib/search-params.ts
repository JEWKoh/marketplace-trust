import { sortField } from "../../../../contracts/catalog/listing-fields";
import type { SearchQuery, SortName } from "./marketplace-client";

export type RawParams = Record<string, string | string[] | undefined>;

/** The filters as the form shows them: prices in dollars, as typed. Only values that passed the checks. */
export type FilterValues = { q: string; category: string; minPrice: string; maxPrice: string; sort: SortName };

export type ParsedSearch = {
  query: SearchQuery;
  values: FilterValues;
  /** True when a value was dropped because it was not valid. */
  ignored: boolean;
  /** True when the visitor sent any filter or page, so the result is an answer to an action. */
  active: boolean;
};

const priceText = /^\d{1,5}(\.\d{1,2})?$/;
const slugText = /^[a-z0-9-]{1,40}$/;
const pageText = /^\d{1,4}$/;

const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? (value[0] ?? "") : (value ?? "")).trim();

function dollarsToCents(text: string): number | null {
  if (!priceText.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return cents >= 100 && cents <= 1000000 ? cents : null;
}

/** Search parameters are untrusted (NF-ZT-08). A value that is not valid is dropped and the visitor is told. */
export function parseSearchParams(params: RawParams): ParsedSearch {
  const query: SearchQuery = {};
  const values: FilterValues = { q: "", category: "", minPrice: "", maxPrice: "", sort: "newest" };
  let ignored = false;

  const q = first(params["q"]);
  if (q !== "") {
    if (q.length <= 80) (query.q = q), (values.q = q);
    else ignored = true;
  }
  const category = first(params["category"]);
  if (category !== "") {
    if (slugText.test(category)) (query.category = category), (values.category = category);
    else ignored = true;
  }
  for (const name of ["minPrice", "maxPrice"] as const) {
    const text = first(params[name]);
    if (text === "") continue;
    const cents = dollarsToCents(text);
    if (cents === null) ignored = true;
    else (query[name] = cents), (values[name] = text);
  }
  const sort = first(params["sort"]);
  if (sort !== "") {
    const parsed = sortField.safeParse(sort);
    if (parsed.success) (query.sort = parsed.data), (values.sort = parsed.data);
    else ignored = true;
  }
  const page = first(params["page"]);
  if (page !== "") {
    if (pageText.test(page) && Number(page) >= 1) query.page = Number(page);
    else ignored = true;
  }
  const active = Object.values(params).some((value) => first(value) !== "");
  return { query, values, ignored, active };
}

/** The address of a search page: only the values that are set. */
export function searchHref(values: FilterValues, page: number): string {
  const query = new URLSearchParams();
  if (values.q !== "") query.set("q", values.q);
  if (values.category !== "") query.set("category", values.category);
  if (values.minPrice !== "") query.set("minPrice", values.minPrice);
  if (values.maxPrice !== "") query.set("maxPrice", values.maxPrice);
  if (values.sort !== "newest") query.set("sort", values.sort);
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return text === "" ? "/search" : `/search?${text}`;
}
