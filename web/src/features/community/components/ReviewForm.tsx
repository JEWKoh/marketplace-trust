"use client";

import { useState, type FormEvent } from "react";
import { useCommunityActions, type SendReviewResult } from "../../../hooks/use-community-actions";
import { reviewCaps } from "../../../shared/lib/limits";
import type { CreateReviewInput, Review } from "../../../shared/lib/marketplace-client";
import { reviewStatusWords } from "../../../shared/lib/review-words";
import { ErrorSummary, type FieldProblem } from "../../../shared/ui/ErrorSummary";
import { TextField } from "../../../shared/ui/TextField";
import { StarInput } from "./StarInput";

type Props = {
  listingId: string;
  /** The call that saves the review. The default calls the web route handler. */
  send?: (input: CreateReviewInput) => Promise<SendReviewResult>;
};

type Problems = { stars?: string; body?: string };

function validate(stars: number, body: string): Problems {
  const found: Problems = {};
  if (stars === 0) found.stars = "Choose a star rating.";
  if (body === "" || body.trim() === "") found.body = "Enter a review.";
  else if (body.length > reviewCaps.body) found.body = `Use at most ${reviewCaps.body} characters.`;
  return found;
}

/** The review form (F-WEB-18): stars and text, then the status of the saved review in words. The text is never trimmed. */
export function ReviewForm({ listingId, send }: Props) {
  const actions = useCommunityActions();
  const [stars, setStars] = useState(0);
  const [body, setBody] = useState("");
  const [problems, setProblems] = useState<Problems>({});
  const [serverError, setServerError] = useState<string | undefined>();
  const [sent, setSent] = useState<Review | undefined>();
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const starsId = `review-stars-${listingId}`;
  const bodyId = `review-body-${listingId}`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const found = validate(stars, body);
    setProblems(found);
    setServerError(undefined);
    if (found.stars !== undefined || found.body !== undefined) {
      setAttempt((count) => count + 1);
      return;
    }
    setPending(true);
    const result = await (send ?? actions.sendReview)({ listingId, stars, body });
    setPending(false);
    if (result.ok) {
      setSent(result.review);
      setBody("");
      setStars(0);
    } else {
      setSent(undefined);
      setServerError(result.message);
    }
  }

  const list: FieldProblem[] = [
    ...(problems.stars ? [{ fieldId: starsId, message: problems.stars }] : []),
    ...(problems.body ? [{ fieldId: bodyId, message: problems.body }] : []),
  ];

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)} className="form">
      <ErrorSummary problems={list} attempt={attempt} />
      {serverError ? (
        <p role="alert" className="field-error">
          {serverError}
        </p>
      ) : null}
      <div className="field">
        <p id={`${starsId}-label`}>
          Rating <span className="required-note">(required)</span>
        </p>
        <StarInput id={starsId} value={stars} onChange={setStars} invalid={problems.stars !== undefined} />
        {problems.stars ? <p className="field-error">{`Error: ${problems.stars}`}</p> : null}
      </div>
      <TextField id={bodyId} label="Review" multiline value={body} onChange={setBody} error={problems.body} helper={`Up to ${reviewCaps.body} characters, plain text.`} />
      <button type="submit" className="button button-primary" disabled={pending}>
        Send review
      </button>
      {sent ? (
        <div role="status">
          <p>{`Status: ${reviewStatusWords[sent.status]}`}</p>
        </div>
      ) : null}
    </form>
  );
}
