// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import text from "../../../content/admin.json";
import { PasswordInput } from "@/components/admin/password-input";

/*
 * The admin's password field with its show/hide button (owner, 2026-12-17). The look
 * (focus ring, 44px button) is checked in the browser: tests/e2e/admin-placeholders.spec.ts.
 */

afterEach(cleanup);

function renderField(autoComplete: string) {
  render(
    <form onSubmit={(e) => e.preventDefault()}>
      <label htmlFor="pw">Password</label>
      <PasswordInput id="pw" name="password" autoComplete={autoComplete} maxLength={200} placeholder="Enter your password" />
      <button type="submit">Send</button>
    </form>,
  );
  const input = document.getElementById("pw") as HTMLInputElement;
  const toggle = screen.getByRole("button", { name: text.password_toggle });
  return { input, toggle };
}

describe("PasswordInput", () => {
  it("starts hidden; the button is a plain button with one label, linked to the field", () => {
    const { input, toggle } = renderField("current-password");
    expect(input.type).toBe("password");
    expect(toggle.getAttribute("type")).toBe("button");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe("pw");
    expect(toggle.getAttribute("aria-label")).toBe("Show password");
    // Reachable by keyboard: a real button, not disabled, not taken out of the tab order.
    expect((toggle as HTMLButtonElement).disabled).toBe(false);
    expect(toggle.tabIndex).toBe(0);
    // The icon is decoration only.
    expect(toggle.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("the button shows the password, then hides it again; aria-pressed follows; the label stays", () => {
    const { input, toggle } = renderField("current-password");
    fireEvent.change(input, { target: { value: "Secret-Phrase-1!" } });
    fireEvent.click(toggle);
    expect(input.type).toBe("text");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(toggle.getAttribute("aria-label")).toBe("Show password");
    expect(input.value).toBe("Secret-Phrase-1!");
    fireEvent.click(toggle);
    expect(input.type).toBe("password");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(input.value).toBe("Secret-Phrase-1!");
  });

  it("the field is hidden again when its form is sent", () => {
    const { input, toggle } = renderField("new-password");
    fireEvent.click(toggle);
    expect(input.type).toBe("text");
    fireEvent.submit(input.form!);
    expect(input.type).toBe("password");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("a password manager sees the same field whether shown or hidden: autocomplete, name, id, limits", () => {
    for (const autoComplete of ["current-password", "new-password"]) {
      const { input, toggle } = renderField(autoComplete);
      const attrs = () => ({
        autocomplete: input.getAttribute("autocomplete"),
        name: input.name,
        id: input.id,
        maxLength: input.maxLength,
        placeholder: input.placeholder,
        className: input.className,
      });
      const before = attrs();
      expect(before.autocomplete).toBe(autoComplete);
      expect(before.className).toContain("field-control");
      fireEvent.click(toggle);
      expect(attrs()).toEqual(before);
      fireEvent.click(toggle);
      expect(attrs()).toEqual(before);
      cleanup();
    }
  });
});
