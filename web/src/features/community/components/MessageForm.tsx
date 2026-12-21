"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useCommunityActions, type SendMessageResult } from "../../../hooks/use-community-actions";
import { messageCaps } from "../../../shared/lib/limits";
import type { Message, SendMessageInput } from "../../../shared/lib/marketplace-client";
import { messageStatusWords } from "../../../shared/lib/message-words";
import { ErrorSummary, type FieldProblem } from "../../../shared/ui/ErrorSummary";
import { TextField } from "../../../shared/ui/TextField";

type Props = {
  listingId: string;
  /** The buyer of the thread. Set when a seller answers. */
  buyerId?: string;
  submitLabel?: string;
  /** The call that saves the message. The default calls the web route handler. */
  send?: (input: SendMessageInput) => Promise<SendMessageResult>;
};

function validate(body: string): string | undefined {
  if (body === "" || body.trim() === "") return "Enter a message.";
  if (body.length > messageCaps.body) return `Use at most ${messageCaps.body} characters.`;
  return undefined;
}

/** The form that sends a message (F-WEB-12). It keeps only its own form state, shows the status of the sent message in words and never trims the text. */
export function MessageForm({ listingId, buyerId, submitLabel = "Send message", send }: Props) {
  const actions = useCommunityActions();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [serverError, setServerError] = useState<string | undefined>();
  const [sent, setSent] = useState<Message | undefined>();
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const found = validate(body);
    setError(found);
    setServerError(undefined);
    if (found !== undefined) {
      setAttempt((count) => count + 1);
      return;
    }
    setPending(true);
    const result = await (send ?? actions.send)({ listingId, ...(buyerId === undefined ? {} : { buyerId }), body });
    setPending(false);
    if (result.ok) {
      setSent(result.message);
      setBody("");
    } else {
      setSent(undefined);
      setServerError(result.message);
    }
  }

  const problems: FieldProblem[] = error ? [{ fieldId: `message-body-${listingId}`, message: error }] : [];

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)} className="form">
      <ErrorSummary problems={problems} attempt={attempt} />
      {serverError ? (
        <p role="alert" className="field-error">
          {serverError}
        </p>
      ) : null}
      <TextField id={`message-body-${listingId}`} label="Message" multiline value={body} onChange={setBody} error={error} helper={`Up to ${messageCaps.body} characters, plain text.`} />
      <button type="submit" className="button button-primary" disabled={pending}>
        {submitLabel}
      </button>
      {sent ? (
        <div role="status">
          <p>{`Status: ${messageStatusWords[sent.status]}`}</p>
          <Link href="/inbox">Open your inbox</Link>
        </div>
      ) : null}
    </form>
  );
}
