export const getAssetPath = (path: string) => {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  // 将 .png 转换为 public/webp/ 路径下的 .webp
  // 例如 /images/foo/bar.png -> /webp/images/foo/bar.webp
  if (normalizedPath.endsWith(".png")) {
    const webpPath = `/webp${normalizedPath.replace(/\.png$/, ".webp")}`;
    return `${basePath}${webpPath}`;
  }

  return `${basePath}${normalizedPath}`;
};

// BWIKI 在编译时替换此模块，按发布版本读取分片 JSON。
export async function fetchPublicJson(path: string, options?: { signal?: AbortSignal }) {
  if (process.env.NODE_ENV === "development") {
    if (path === "/search-index.json") path = "/api/dev-search";
    if (path === "/weapon-stats.json") path = "/api/dev-weapon-stats";
  }
  const response = await fetch(getAssetPath(path), options);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}
