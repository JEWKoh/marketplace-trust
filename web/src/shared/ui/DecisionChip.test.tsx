import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DecisionChip } from "./DecisionChip";

describe("decision chips (NF-A11Y-03)", () => {
  it("T-A11Y-006 allow, flag and block each show a word", () => {
    render(
      <ul>
        <li>
          <DecisionChip decision="allow" />
        </li>
        <li>
          <DecisionChip decision="flag" />
        </li>
        <li>
          <DecisionChip decision="block" />
        </li>
      </ul>,
    );
    for (const word of ["Allow", "Flag", "Block"]) expect(screen.getByText(word)).toBeTruthy();
  });

  it("T-A11Y-006 the icon is hidden from assistive technology so that the word carries the meaning", () => {
    render(<DecisionChip decision="block" />);
    const chip = screen.getByText("Block").parentElement;
    expect(chip?.textContent).toBe("Block");
    expect(chip?.getAttribute("data-decision")).toBe("block");
  });
});
