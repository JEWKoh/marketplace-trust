"use client";

import { useState, type FormEvent } from "react";
import { formatPrice } from "../../../shared/lib/format-price";
import { fieldCaps, priceRangeCents } from "../../../shared/lib/limits";
import { ErrorSummary, type FieldProblem } from "../../../shared/ui/ErrorSummary";
import { TextField } from "../../../shared/ui/TextField";

type Listing = { title: string; description: string; priceCents: number };
type Errors = Partial<Record<"title" | "description" | "price", string>>;

const priceShape = /^\d+(\.\d{1,2})?$/;

function validate(title: string, description: string, price: string): { errors: Errors; priceCents: number } {
  const errors: Errors = {};
  if (title.trim() === "") errors.title = "Enter a title.";
  else if (title.trim().length > fieldCaps.title) errors.title = `Use at most ${fieldCaps.title} characters.`;
  if (description.trim() === "") errors.description = "Enter a description.";
  else if (description.trim().length > fieldCaps.description) errors.description = `Use at most ${fieldCaps.description} characters.`;
  const priceCents = priceShape.test(price.trim()) ? Math.round(Number(price.trim()) * 100) : Number.NaN;
  if (!(priceCents >= priceRangeCents.min && priceCents <= priceRangeCents.max)) {
    errors.price = `Enter a price between ${formatPrice(priceRangeCents.min)} and ${formatPrice(priceRangeCents.max)}.`;
  }
  return { errors, priceCents };
}

/** Local form state only. The submit handler is given by the page. */
export function SellForm({ onSubmit }: { onSubmit: (listing: Listing) => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [attempt, setAttempt] = useState(0);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const found = validate(title, description, price);
    setErrors(found.errors);
    if (Object.keys(found.errors).length > 0) {
      setAttempt((count) => count + 1);
      return;
    }
    onSubmit({ title: title.trim(), description: description.trim(), priceCents: found.priceCents });
  }

  const problems: FieldProblem[] = [];
  if (errors.title) problems.push({ fieldId: "sell-title", message: errors.title });
  if (errors.description) problems.push({ fieldId: "sell-description", message: errors.description });
  if (errors.price) problems.push({ fieldId: "sell-price", message: errors.price });

  return (
    <form noValidate onSubmit={handleSubmit} className="form">
      <ErrorSummary problems={problems} attempt={attempt} />
      <TextField id="sell-title" label="Title" value={title} onChange={setTitle} error={errors.title} />
      <TextField id="sell-description" label="Description" multiline value={description} onChange={setDescription} error={errors.description} />
      <TextField id="sell-price" label="Price in dollars" inputMode="decimal" helper="For example 18.00" value={price} onChange={setPrice} error={errors.price} />
      <button type="submit" className="button button-primary">
        Create listing
      </button>
    </form>
  );
}
