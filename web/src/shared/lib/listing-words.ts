import type { ListingDetail } from "./marketplace-client";

type Status = ListingDetail["status"];

/** The words an owner sees for a status (UIUX.md section 5). Other users see no status at all. */
export const statusWords: Record<Status, string> = {
  published: "Published",
  pending: "Pending",
  held: "Under review",
  blocked: "Not published",
};

/** Short reasons in words for the hold reason codes of SPEC.md section 6. An unknown code gets the general sentence. */
export function holdReasonWords(reason: string | null): string | null {
  if (reason === null) return null;
  if (reason.startsWith("injection_rule_") || reason === "injection_model") return "The text looks like an instruction to a system, so a person will look at it.";
  if (reason === "toxicity_model") return "The text may be abusive, so a person will look at it.";
  if (reason === "spam_model") return "The text looks like spam, so a person will look at it.";
  if (reason === "trust_unavailable" || reason === "moderation_unavailable") return "The checks are not available right now, so a person will look at it.";
  return "A person will look at it.";
}

/** The label of a picture in the picker: its key with a capital letter. */
export function pictureName(key: string): string {
  return key.charAt(0).toUpperCase() + key.slice(1);
}

/** The catalog alt text of a picture. The title is the fallback so that an image never has an empty name. */
export function altOf(pictures: readonly { key: string; alt: string }[], key: string, fallback: string): string {
  return pictures.find((picture) => picture.key === key)?.alt ?? fallback;
}
