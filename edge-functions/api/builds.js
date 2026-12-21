import forwardWikiRequest from "./studio.js";

// EdgeOne needs an explicit handler here to discover the /api/builds route.
export default async function onRequest(context) {
  return forwardWikiRequest(context);
}
