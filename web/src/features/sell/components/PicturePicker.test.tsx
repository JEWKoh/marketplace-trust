import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fakePictures } from "../../../shared/lib/fake-catalog-data";
import { PicturePicker } from "./PicturePicker";

function Harness() {
  const [value, setValue] = useState("");
  return <PicturePicker pictures={fakePictures} value={value} onChange={setValue} />;
}

const checked = (radios: HTMLElement[]) => radios.filter((radio) => (radio as HTMLInputElement).checked);

describe("picture picker (F-WEB-07, UIUX.md section 3)", () => {
  it("T-WEB-019 is a radio group of 12 pictures, each named", () => {
    render(<Harness />);
    const group = screen.getByRole("radiogroup", { name: "Picture" });
    const radios = within(group).getAllByRole("radio");
    expect(radios).toHaveLength(12);
    expect(within(group).getByRole("radio", { name: "Teapot" })).toBeTruthy();
    expect(checked(radios)).toHaveLength(0);
  });

  it("T-WEB-019 Enter selects the focused picture", () => {
    render(<Harness />);
    const radios = screen.getAllByRole("radio");
    radios[0]!.focus();
    fireEvent.keyDown(radios[0]!, { key: "Enter" });
    expect(checked(screen.getAllByRole("radio")).map((radio) => radio.getAttribute("value"))).toEqual(["mug"]);
  });

  it("T-WEB-019 arrow keys move the selection and the focus, wrapping at the ends, and only one is selected", () => {
    render(<Harness />);
    const radios = () => screen.getAllByRole("radio");
    radios()[0]!.focus();
    fireEvent.keyDown(radios()[0]!, { key: "Enter" });
    fireEvent.keyDown(radios()[0]!, { key: "ArrowRight" });
    expect(checked(radios()).map((radio) => radio.getAttribute("value"))).toEqual(["teapot"]);
    expect(document.activeElement).toBe(radios()[1]);
    fireEvent.keyDown(radios()[1]!, { key: "ArrowDown" });
    expect(checked(radios()).map((radio) => radio.getAttribute("value"))).toEqual(["lamp"]);
    fireEvent.keyDown(radios()[2]!, { key: "ArrowLeft" });
    fireEvent.keyDown(radios()[1]!, { key: "ArrowUp" });
    fireEvent.keyDown(radios()[0]!, { key: "ArrowLeft" });
    expect(checked(radios()).map((radio) => radio.getAttribute("value"))).toEqual(["gloves"]);
    expect(document.activeElement).toBe(radios()[11]);
  });

  it("T-WEB-019 Enter in the picker does not submit the form", () => {
    let submitted = false;
    render(
      <form onSubmit={(event) => ((submitted = true), event.preventDefault())}>
        <Harness />
      </form>,
    );
    fireEvent.keyDown(screen.getAllByRole("radio")[3]!, { key: "Enter" });
    expect(submitted).toBe(false);
    expect((screen.getAllByRole("radio")[3] as HTMLInputElement).checked).toBe(true);
  });

  it("T-WEB-019 only the selected picture, or the first when none is, is in the tab order", () => {
    render(<Harness />);
    expect(screen.getAllByRole("radio").filter((radio) => (radio as HTMLInputElement).tabIndex === 0)).toHaveLength(1);
    fireEvent.click(screen.getByRole("radio", { name: "Hat" }));
    const stops = screen.getAllByRole("radio").filter((radio) => (radio as HTMLInputElement).tabIndex === 0);
    expect(stops.map((radio) => radio.getAttribute("value"))).toEqual(["hat"]);
  });
});
