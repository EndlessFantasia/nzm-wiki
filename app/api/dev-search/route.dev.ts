import { getSearchItems } from "@/scripts/generate-search-index";

export async function GET() {
  return Response.json(await getSearchItems());
}
