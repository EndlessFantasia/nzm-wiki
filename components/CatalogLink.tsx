"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { canReturnToCatalog, rememberCatalogNavigation } from "@/lib/catalog-navigation";

type CatalogLinkProps = Omit<ComponentProps<typeof Link>, "href"> & {
  href: string;
};

export function CatalogBackLink({ href, ...props }: CatalogLinkProps) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Link {...props} href={href} onNavigate={event => {
      if (!canReturnToCatalog(pathname)) return;
      event.preventDefault();
      router.back();
    }} />
  );
}

export function CatalogLink({
  href,
  onClick,
  ...props
}: CatalogLinkProps) {
  return (
    <Link
      {...props}
      href={href}
      onClick={(event) => {
        onClick?.(event);
        if (
          !event.defaultPrevented &&
          event.button === 0 &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey
        ) {
          rememberCatalogNavigation(href);
        }
      }}
    />
  );
}
