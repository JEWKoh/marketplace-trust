import { listingRoutes } from "../../../../server/listing-routes";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return listingRoutes.get(request, (await context.params).id);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return listingRoutes.update(request, (await context.params).id);
}
