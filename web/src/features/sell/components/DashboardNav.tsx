import Link from "next/link";

const tabs = [
  { key: "listings", label: "Listings", href: "/dashboard" },
  { key: "orders", label: "Orders", href: "/dashboard/orders" },
] as const;

/** The tabs of the seller dashboard. The current one is marked with aria-current. */
export function DashboardNav({ current }: { current: (typeof tabs)[number]["key"] }) {
  return (
    <nav aria-label="Dashboard" className="dashboard-nav">
      <ul>
        {tabs.map((tab) => (
          <li key={tab.key}>
            <Link href={tab.href} aria-current={tab.key === current ? "page" : undefined}>
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
