import { listingRoutes } from "../../../../../server/listing-routes";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return listingRoutes.archive(request, (await context.params).id);
}
