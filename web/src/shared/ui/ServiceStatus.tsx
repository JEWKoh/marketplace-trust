"use client";

import { useServiceHealth } from "../../hooks/use-service-health";
import { serviceNames, type ServiceName } from "../lib/marketplace-client";

const labels: Record<ServiceName, string> = {
  identity: "Identity",
  catalog: "Catalog",
  community: "Community",
  orders: "Orders",
  moderation: "Moderation",
};

function ServiceStatusItem({ service }: { service: ServiceName }) {
  const health = useServiceHealth(service);
  const word = health.isPending ? "checking" : health.data?.kind === "ok" ? "available" : "not available";
  return <li>{`${labels[service]}: ${word}`}</li>;
}

/** Shows whether each service answers, through the MarketplaceClient of the nearest provider. */
export function ServiceStatus() {
  return (
    <section aria-labelledby="service-status-title">
      <h2 id="service-status-title">Service status</h2>
      <ul>
        {serviceNames.map((service) => (
          <ServiceStatusItem key={service} service={service} />
        ))}
      </ul>
    </section>
  );
}
