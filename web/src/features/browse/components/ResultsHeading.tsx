"use client";

import { useEffect, useRef } from "react";

/** The count line of a result list. After a filter was applied the page loads again and focus returns here (F-WEB-04). */
export function ResultsHeading({ text, focus }: { text: string; focus: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) heading.current?.focus();
  }, [focus]);
  return (
    <h2 tabIndex={-1} ref={heading}>
      {text}
    </h2>
  );
}
