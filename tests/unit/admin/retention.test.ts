import { describe, expect, it } from "vitest";
import {
  isRetentionChoice,
  readRetention,
  RETENTION_CHOICES,
} from "@/lib/admin/retention";
import { adminText } from "@/lib/admin/text";

/*
 * The retention rule's answer as the Settings page reads it (docs/admin-v2-plan.md P4;
 * the database's side is in tests/db/retention.test.ts).
 */

const ON = {
  months: 12,
  changed_on: "2026-12-15",
  next_day: "2026-12-16",
  next_run: 200,
  oldest_received: "2025-01-02T18:00:00+00:00",
};
const OFF = {
  months: null,
  changed_on: null,
  next_day: null,
  next_run: 0,
  oldest_received: null,
};

describe("the retention rule's answer", () => {
  it("reads the rule, the next run and the oldest lead", () => {
    expect(readRetention(ON)).toEqual({
      choice: "12",
      nextDay: "2026-12-16",
      nextRun: 200,
      oldestReceived: "2025-01-02T18:00:00+00:00",
    });
    expect(readRetention(OFF)).toEqual({
      choice: "off",
      nextDay: null,
      nextRun: 0,
      oldestReceived: null,
    });
  });

  it("anything else is not an answer (the page then says the numbers could not be read)", () => {
    for (const bad of [
      null,
      "12",
      [],
      { ...ON, months: 6 },
      { ...ON, months: "12" },
      { ...ON, next_run: 201 },
      { ...ON, next_run: -1 },
      { ...ON, next_day: "tomorrow" },
      { ...ON, next_day: null },
      { ...OFF, next_run: 3 },
      { ...OFF, next_day: "2026-12-16" },
      { ...ON, oldest_received: "not a date" },
    ]) {
      expect(readRetention(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it("the four choices, each with its words in content/admin.json", () => {
    expect(RETENTION_CHOICES).toEqual(["off", "12", "24", "36"]);
    for (const c of RETENTION_CHOICES) {
      expect(isRetentionChoice(c)).toBe(true);
      expect(adminText.settings.retention.rules[c]).toBeTruthy();
    }
    for (const c of ["", "6", "48", 12, null])
      expect(isRetentionChoice(c)).toBe(false);
  });
});
