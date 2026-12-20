"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { reloadAt } from "../../../hooks/use-account-actions";
import { useOrderActions } from "../../../hooks/use-order-actions";
import { ErrorSummary, type FieldProblem } from "../../../shared/ui/ErrorSummary";
import { TextField } from "../../../shared/ui/TextField";
import { useCartStore } from "../../../store/cart-store";

type Field = "name" | "line1" | "city" | "postcode" | "country";
type Values = Record<Field, string>;

const labels: Record<Field, string> = { name: "Full name", line1: "Address line", city: "City", postcode: "Postcode", country: "Country" };
const missing: Record<Field, string> = {
  name: "Enter your full name.",
  line1: "Enter your address.",
  city: "Enter your city.",
  postcode: "Enter your postcode.",
  country: "Enter your country.",
};
const fieldCap = 100;
/** Orders refuses 13 to 19 digits in a row in any address text (F-ORD-02). The form says so before sending. */
const cardLikeDigits = /\d{13,19}/;

function validate(values: Values): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  for (const field of Object.keys(labels) as Field[]) {
    const text = values[field].trim();
    if (text === "") errors[field] = missing[field];
    else if (text.length > fieldCap) errors[field] = `Use at most ${fieldCap} characters.`;
    else if (cardLikeDigits.test(text)) errors[field] = "Do not enter numbers with 13 or more digits in a row. This shop takes no card data.";
  }
  return errors;
}

/**
 * The address form and the demo payment step (F-WEB-14). The payment step is text only: it has no input, because no
 * card data is taken. Form text is local state. The lines come from the cart store and carry no price.
 */
export function CheckoutForm({ onPlaced = (id: string) => reloadAt(`/orders/${id}`) }: { onPlaced?: (orderId: string) => void }) {
  const lines = useCartStore((state) => state.cartLines);
  const removeLine = useCartStore((state) => state.removeLine);
  const actions = useOrderActions();
  const [ready, setReady] = useState(false);
  const [values, setValues] = useState<Values>({ name: "", line1: "", city: "", postcode: "", country: "" });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [attempt, setAttempt] = useState(0);
  const [serverError, setServerError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    void Promise.resolve(useCartStore.persist.rehydrate()).then(() => setReady(true));
  }, []);

  // Until the stored cart is read the form is shown, so a signed-in buyer with a cart sees no flash of an empty page.
  if (ready && lines.length === 0) {
    return (
      <section className="notice">
        <p>Your cart is empty.</p>
        <Link href="/" className="button button-primary">
          Start shopping
        </Link>
      </section>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    setServerError(undefined);
    if (Object.keys(found).length > 0) {
      setAttempt((count) => count + 1);
      return;
    }
    setPending(true);
    const trimmed = Object.fromEntries((Object.keys(labels) as Field[]).map((field) => [field, values[field].trim()])) as Values;
    const result = await actions.place({
      lines: lines.map((line) => ({ listingId: line.listingId, quantity: line.quantity })),
      address: trimmed,
      payment: { method: "demo" },
    });
    setPending(false);
    if (!result.ok) {
      setServerError(result.message);
      return;
    }
    for (const line of lines) removeLine(line.listingId);
    onPlaced(result.order.id);
  }

  const problems: FieldProblem[] = (Object.keys(labels) as Field[]).flatMap((field) => (errors[field] ? [{ fieldId: field, message: errors[field] }] : []));

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)} className="form">
      <ErrorSummary problems={problems} attempt={attempt} />
      {serverError ? (
        <p role="alert" className="form-error">
          {serverError}
        </p>
      ) : null}
      <fieldset>
        <legend>Delivery address</legend>
        <TextField id="name" label={labels.name} autoComplete="name" value={values.name} onChange={(value) => setValues({ ...values, name: value })} error={errors.name} />
        <TextField id="line1" label={labels.line1} autoComplete="address-line1" value={values.line1} onChange={(value) => setValues({ ...values, line1: value })} error={errors.line1} />
        <TextField id="city" label={labels.city} autoComplete="address-level2" value={values.city} onChange={(value) => setValues({ ...values, city: value })} error={errors.city} />
        <TextField id="postcode" label={labels.postcode} autoComplete="postal-code" value={values.postcode} onChange={(value) => setValues({ ...values, postcode: value })} error={errors.postcode} />
        <TextField id="country" label={labels.country} autoComplete="country-name" value={values.country} onChange={(value) => setValues({ ...values, country: value })} error={errors.country} />
      </fieldset>
      <section aria-labelledby="payment-title">
        <h2 id="payment-title">Payment</h2>
        <p>Demo payment, no card needed</p>
      </section>
      <button type="submit" className="button button-primary" disabled={pending}>
        Place order
      </button>
    </form>
  );
}
