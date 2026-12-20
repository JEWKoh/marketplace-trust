import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusProvider, StatusRegion, useAnnounce } from "./StatusRegion";

function Announcer({ text }: { text: string }) {
  const announce = useAnnounce();
  return (
    <button type="button" onClick={() => announce(text)}>
      Say it
    </button>
  );
}

describe("status region (NF-A11Y-03)", () => {
  it("T-A11Y-005 messages go through the one polite region", () => {
    render(
      <StatusProvider>
        <Announcer text="Saved" />
        <StatusRegion />
      </StatusProvider>,
    );
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toBe("");
    act(() => screen.getByRole("button", { name: "Say it" }).click());
    expect(screen.getByRole("status").textContent).toBe("Saved");
  });
});
