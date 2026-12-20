import { AppError } from "../domain/errors.js";
import type { CatalogClient, CatalogListing } from "../domain/ports.js";
import { catalogListingResponse } from "../domain/schemas.js";
import { callService } from "./service-call.js";

export interface CatalogClientOptions {
  baseUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
}

/** Calls catalog with the community_to_catalog token. A missing listing is null. Every other failure is E_UPSTREAM (NF-ZT-05). */
export class HttpCatalogClient implements CatalogClient {
  constructor(private readonly options: CatalogClientOptions) {}

  async listing(id: string): Promise<CatalogListing | null> {
    const result = await callService({
      baseUrl: this.options.baseUrl,
      token: this.options.token,
      path: `/internal/v1/listings/${encodeURIComponent(id)}`,
      schema: catalogListingResponse,
      ...(this.options.fetchImpl ? { fetchImpl: this.options.fetchImpl } : {}),
    });
    if (result.kind === "ok") return result.data;
    if (result.kind === "error" && result.code === "E_NOT_FOUND") return null;
    throw new AppError("E_UPSTREAM");
  }
}
