"use client";

import { useEffect, useRef } from "react";

export type FieldProblem = { fieldId: string; message: string };

/** Lists each error as a link to its field. Focus moves here after each failed submit (UIUX.md section 5). */
export function ErrorSummary({ problems, attempt }: { problems: readonly FieldProblem[]; attempt: number }) {
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    summary.current?.focus();
  }, [attempt]);
  if (problems.length === 0) return null;
  return (
    <div role="alert" tabIndex={-1} ref={summary} className="error-summary">
      <h2>There is a problem</h2>
      <ul>
        {problems.map((problem) => (
          <li key={problem.fieldId}>
            <a href={`#${problem.fieldId}`}>{problem.message}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}
