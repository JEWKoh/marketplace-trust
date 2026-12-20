"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type StatusValue = { message: string; announce: (message: string) => void };

const StatusContext = createContext<StatusValue>({ message: "", announce: () => {} });

/** Holds the text of the one polite status region of the page. */
export function StatusProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  return <StatusContext.Provider value={{ message, announce: setMessage }}>{children}</StatusContext.Provider>;
}

/** The only polite live region of the shell (NF-A11Y-03). Results of actions are announced here. */
export function StatusRegion() {
  const { message } = useContext(StatusContext);
  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="status-region">
      {message}
    </div>
  );
}

export function useAnnounce(): (message: string) => void {
  return useContext(StatusContext).announce;
}
