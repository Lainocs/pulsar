"use client";

import Link, { useLinkStatus } from "next/link";

function Label({ children }: { children: string }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? "is-pending" : undefined}>{children}</span>;
}

export default function PeriodNav({
  periods,
  active,
}: {
  periods: { slug: string; label: string; href: string; kind: string }[];
  active: string;
}) {
  const link = (p: (typeof periods)[number]) => (
    <Link
      key={p.slug}
      href={p.href}
      scroll={false}
      prefetch={false}
      rel="nofollow"
      aria-current={p.slug === active ? "true" : undefined}
    >
      <Label>{p.label}</Label>
    </Link>
  );
  return (
    <nav className="periods" aria-label="Période">
      <span>{periods.filter((p) => p.kind !== "year").map(link)}</span>
      <span>{periods.filter((p) => p.kind === "year").map(link)}</span>
    </nav>
  );
}
