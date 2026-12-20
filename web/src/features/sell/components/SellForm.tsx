"use client";

import { useState, type FormEvent } from "react";
import { formatPrice } from "../../../shared/lib/format-price";
import { fieldCaps, priceRangeCents } from "../../../shared/lib/limits";
import type { CreateListingInput, Pictures } from "../../../shared/lib/marketplace-client";
import { ErrorSummary, type FieldProblem } from "../../../shared/ui/ErrorSummary";
import { SelectField } from "../../../shared/ui/SelectField";
import { TextField } from "../../../shared/ui/TextField";
import { PicturePicker } from "./PicturePicker";

export type ListingFields = CreateListingInput;
type Errors = Partial<Record<"title" | "description" | "price" | "category" | "picture", string>>;

const priceShape = /^\d+(\.\d{1,2})?$/;

type Props = {
  categories: readonly { slug: string; name: string }[];
  pictures: Pictures["pictures"];
  onSubmit: (listing: ListingFields) => void;
  initial?: ListingFields;
  submitLabel?: string;
  serverError?: string;
  pending?: boolean;
};

function validate(fields: { title: string; description: string; price: string; category: string; picture: string }, known: Props): { errors: Errors; priceCents: number } {
  const { title, description, price, category, picture } = fields;
  const errors: Errors = {};
  if (title.trim() === "") errors.title = "Enter a title.";
  else if (title.trim().length > fieldCaps.title) errors.title = `Use at most ${fieldCaps.title} characters.`;
  if (description.trim() === "") errors.description = "Enter a description.";
  else if (description.trim().length > fieldCaps.description) errors.description = `Use at most ${fieldCaps.description} characters.`;
  const priceCents = priceShape.test(price.trim()) ? Math.round(Number(price.trim()) * 100) : Number.NaN;
  if (!(priceCents >= priceRangeCents.min && priceCents <= priceRangeCents.max)) {
    errors.price = `Enter a price between ${formatPrice(priceRangeCents.min)} and ${formatPrice(priceRangeCents.max)}.`;
  }
  if (!known.categories.some((candidate) => candidate.slug === category)) errors.category = "Choose a category.";
  if (!known.pictures.some((candidate) => candidate.key === picture)) errors.picture = "Choose a picture.";
  return { errors, priceCents };
}

/** Local form state only. The submit handler is given by the page. */
export function SellForm(props: Props) {
  const { categories, pictures, onSubmit, initial, submitLabel = "Create listing", serverError, pending = false } = props;
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [price, setPrice] = useState(initial === undefined ? "" : (initial.priceCents / 100).toFixed(2));
  const [category, setCategory] = useState(initial?.categorySlug ?? "");
  const [picture, setPicture] = useState(initial?.pictureKey ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [attempt, setAttempt] = useState(0);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const found = validate({ title, description, price, category, picture }, props);
    setErrors(found.errors);
    if (Object.keys(found.errors).length > 0) {
      setAttempt((count) => count + 1);
      return;
    }
    const chosen = pictures.find((candidate) => candidate.key === picture);
    if (chosen === undefined) return;
    onSubmit({ title: title.trim(), description: description.trim(), priceCents: found.priceCents, categorySlug: category, pictureKey: chosen.key });
  }

  const problems: FieldProblem[] = [];
  if (errors.title) problems.push({ fieldId: "sell-title", message: errors.title });
  if (errors.description) problems.push({ fieldId: "sell-description", message: errors.description });
  if (errors.price) problems.push({ fieldId: "sell-price", message: errors.price });
  if (errors.category) problems.push({ fieldId: "sell-category", message: errors.category });
  if (errors.picture) problems.push({ fieldId: "sell-picture", message: errors.picture });

  return (
    <form noValidate onSubmit={handleSubmit} className="form">
      <ErrorSummary problems={problems} attempt={attempt} />
      {serverError ? (
        <p role="alert" className="form-error">
          {serverError}
        </p>
      ) : null}
      <TextField id="sell-title" label="Title" value={title} onChange={setTitle} error={errors.title} />
      <TextField id="sell-description" label="Description" multiline value={description} onChange={setDescription} error={errors.description} />
      <TextField id="sell-price" label="Price in dollars" inputMode="decimal" helper="For example 18.00" value={price} onChange={setPrice} error={errors.price} />
      <SelectField
        id="sell-category"
        label="Category"
        value={category}
        onChange={setCategory}
        error={errors.category}
        options={[{ value: "", label: "Choose a category" }, ...categories.map((candidate) => ({ value: candidate.slug, label: candidate.name }))]}
      />
      <PicturePicker pictures={pictures} value={picture} onChange={setPicture} error={errors.picture} />
      <button type="submit" className="button button-primary" disabled={pending}>
        {submitLabel}
      </button>
    </form>
  );
}
