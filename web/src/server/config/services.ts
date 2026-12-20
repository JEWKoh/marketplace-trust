import type { ServiceName } from "../../shared/lib/marketplace-client";

export type ServiceConfig = {
  urlVariable: string;
  tokenVariable: string;
  defaultUrl: string;
  timeoutMs: number;
};

/** URLs, tokens and timeouts of the services web calls (SPEC.md sections 4 and 6.3). Token values come from the environment only. */
export const services: Record<ServiceName, ServiceConfig> = {
  identity: { urlVariable: "IDENTITY_URL", tokenVariable: "TOKEN_WEB_TO_IDENTITY", defaultUrl: "http://127.0.0.1:4001", timeoutMs: 1000 },
  catalog: { urlVariable: "CATALOG_URL", tokenVariable: "TOKEN_WEB_TO_CATALOG", defaultUrl: "http://127.0.0.1:4002", timeoutMs: 2000 },
  community: { urlVariable: "COMMUNITY_URL", tokenVariable: "TOKEN_WEB_TO_COMMUNITY", defaultUrl: "http://127.0.0.1:4003", timeoutMs: 2000 },
  orders: { urlVariable: "ORDERS_URL", tokenVariable: "TOKEN_WEB_TO_ORDERS", defaultUrl: "http://127.0.0.1:4004", timeoutMs: 2000 },
  moderation: { urlVariable: "MODERATION_URL", tokenVariable: "TOKEN_WEB_TO_MODERATION", defaultUrl: "http://127.0.0.1:4005", timeoutMs: 2000 },
};

/** Token length rule from SPEC.md section 4. */
export const minTokenLength = 32;
