"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { queryKeys } from "../../../hooks/query-keys";
import { useModerationActions, type DecideInput, type DecideResult } from "../../../hooks/use-moderation-actions";
import type { QueuePage } from "../../../shared/lib/marketplace-client";
import { noteMax } from "../../../shared/lib/moderation-fields";
import { chipOf, decisionWords, itemCountWords, priorityWords, reasonWords, scoreWords, sourceWords } from "../../../shared/lib/moderation-words";
import { DecisionChip } from "../../../shared/ui/DecisionChip";
import { useAnnounce } from "../../../shared/ui/StatusRegion";

type Props = { initial: QueuePage; page?: number; decide?: (input: DecideInput) => Promise<DecideResult> };

/** A decision that moderation did not apply. The message is shown in the status region and the row comes back. */
class Refused extends Error {}

/**
 * The open items with their decision controls (F-WEB-10). The list lives in the TanStack Query cache. A decision removes
 * the row at once and puts it back, with an announced error, when moderation does not apply it (R2, NF-ST-04). The buttons
 * are a convenience: moderation checks the moderator role and the state of the item itself (NF-ZT-11).
 * The text is plain text: React escapes it, so nothing in it becomes markup (NF-SEC-04).
 */
export function ModerationQueue({ initial, page = 1, decide }: Props) {
  const actions = useModerationActions();
  const send = decide ?? actions.decide;
  const queryClient = useQueryClient();
  const announce = useAnnounce();
  const key = queryKeys.moderationQueue.one(String(page));
  const idBase = useId();
  // Form drafts only: the text of each note and its error. Never server data.
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const { data } = useQuery<QueuePage>({ queryKey: key, queryFn: () => Promise.resolve(initial), initialData: initial, staleTime: Infinity });

  const mutation = useMutation({
    mutationFn: async (input: DecideInput) => {
      const result = await send(input);
      if (!result.ok) throw new Refused(result.message);
      return result.item;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<QueuePage>(key);
      queryClient.setQueryData<QueuePage>(key, (old) => (old === undefined ? old : { ...old, items: old.items.filter((item) => item.id !== input.itemId), total: Math.max(0, old.total - 1) }));
      return { previous };
    },
    onError: (error, _input, context) => {
      if (context?.previous !== undefined) queryClient.setQueryData(key, context.previous);
      announce(error instanceof Refused ? error.message : "The change could not be applied. The item is still open.");
    },
    onSuccess: (_item, input) => announce(`${decisionWords[input.decision]}. The item left the queue.`),
  });

  function submit(itemId: string, decision: "approve" | "reject"): void {
    const note = notes[itemId] ?? "";
    if (note.length > noteMax) {
      setProblems((current) => ({ ...current, [itemId]: `The note must be at most ${noteMax} characters.` }));
      return;
    }
    setProblems((current) => {
      const { [itemId]: _gone, ...rest } = current;
      return rest;
    });
    mutation.mutate({ itemId, decision, ...(note === "" ? {} : { note }) });
  }

  if (data.items.length === 0) {
    return (
      <section aria-labelledby="empty-queue-title" className="notice">
        <h2 id="empty-queue-title">The queue is empty</h2>
        <p>Items that the checks hold or block will appear here.</p>
      </section>
    );
  }

  return (
    <>
      <p>{itemCountWords(data.total)}</p>
      <table className="listing-table">
        <caption>Open items, normal priority first, then low priority, oldest first</caption>
        <thead>
          <tr>
            <th scope="col">Source</th>
            <th scope="col">Priority</th>
            <th scope="col">Checks</th>
            <th scope="col">Text</th>
            <th scope="col">Decision</th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((item) => {
            const noteId = `${idBase}-note-${item.id}`;
            const errorId = `${noteId}-error`;
            const problem = problems[item.id];
            const scores = Object.entries(item.checks);
            return (
              <tr key={item.id}>
                <th scope="row" data-label="Source">
                  {sourceWords[item.sourceType]}
                </th>
                <td data-label="Priority">{priorityWords[item.priority]}</td>
                <td data-label="Checks">
                  <DecisionChip decision={chipOf[item.ownerStatus]} />
                  <p>{reasonWords(item.reason)}</p>
                  {scores.length === 0 ? (
                    <p>No scores</p>
                  ) : (
                    <ul>
                      {scores.map(([name, score]) => (
                        <li key={name}>{scoreWords(name, score)}</li>
                      ))}
                    </ul>
                  )}
                </td>
                <td data-label="Text" className="message-text">
                  {item.text}
                </td>
                <td data-label="Decision">
                  <label htmlFor={noteId}>{`Note (optional, up to ${noteMax} characters)`}</label>
                  <textarea
                    id={noteId}
                    rows={2}
                    value={notes[item.id] ?? ""}
                    aria-invalid={problem === undefined ? undefined : true}
                    aria-describedby={problem === undefined ? undefined : errorId}
                    onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                  />
                  {problem === undefined ? null : (
                    <p id={errorId} className="field-error">
                      {problem}
                    </p>
                  )}
                  <button type="button" className="button button-primary" onClick={() => submit(item.id, "approve")}>
                    Approve
                  </button>
                  <button type="button" className="button button-secondary" onClick={() => submit(item.id, "reject")}>
                    Reject
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
