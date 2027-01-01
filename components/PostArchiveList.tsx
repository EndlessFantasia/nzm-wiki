import Link from "next/link";

export interface PostArchiveItem {
  slug: string;
  catalog?: string;
  title?: string;
  tag?: string | string[];
}

export function PostArchiveList({
  posts,
}: {
  posts: readonly PostArchiveItem[];
}) {
  return (
    <ul className="mx-auto mt-2 flex w-full max-w-xl flex-col items-start gap-3">
      {posts.map((post) => {
        if (post.catalog) return null;
        const tags = post.tag
          ? Array.isArray(post.tag)
            ? post.tag
            : [post.tag]
          : [];

        return (
          <li
            key={post.slug}
            className="flex max-w-full flex-wrap items-center gap-2 text-left"
          >
            {tags.map((tag) => (
              <Link
                key={tag}
                href={`/posts/tags/${encodeURIComponent(tag)}`}
                className="rounded-badge bg-surface-3 px-2 py-0.5 text-xs text-foreground-secondary transition-colors hover:bg-surface-hover"
              >
                {tag}
              </Link>
            ))}
            <Link
              href={`/posts/${post.slug}`}
              className="text-foreground-secondary transition-colors hover:text-foreground-strong"
            >
              {post.title || post.slug}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
