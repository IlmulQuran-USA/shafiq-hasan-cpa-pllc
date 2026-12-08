// Named imports, not `import * as z`: the bundler then leaves out the parts of Zod
// this schema does not use (the form's browser JavaScript, docs/00-PERFORMANCE.md §3).
import {
  boolean,
  discriminatedUnion,
  literal,
  maxLength,
  minLength,
  overwrite,
  refine,
  strictObject,
  string,
  type input,
  type output,
} from "zod/mini";
import { FIELD_LIMITS, FORM_NAMES, type FormName } from "./limits";

/**
 * The one lead schema (docs/04-ARCHITECTURE.md "How a form submission flows"): the
 * browser validates with it before sending (React Hook Form) and `submitLead`
 * validates again on the server with the same function and the same options.
 *
 * `zod/mini` keeps the browser's share small; the rules are the same as full Zod.
 * Every message is an error code, never text: the form shows the code's text from
 * `content/site.json` → `forms.labels.errors`, so all wording stays in content.
 *
 * Fields per variant (docs/02-SITE-STRUCTURE.md "Forms"). There is no field for an
 * SSN, a date of birth, an address or a file, and none can be added through here:
 * the objects are strict, so an unknown key fails validation.
 */

export const ERROR_CODES = ["required", "choose", "email", "phone", "too_long"] as const;
export type LeadErrorCode = (typeof ERROR_CODES)[number];

/** The allowed values of each select and radio group, from `content/site.json`. */
export interface LeadOptions {
  service: readonly string[];
  preferred: readonly string[];
  industry: readonly string[];
  heard: readonly string[];
  bestTime: readonly string[];
}

/** One line: any run of whitespace, line breaks included, becomes one space; trimmed. */
const oneLine = (v: string) => v.replace(/\s+/g, " ").trim();
/** Several lines: Windows and old Mac line breaks become "\n"; trimmed. */
const multiLine = (v: string) => v.replace(/\r\n?/g, "\n").trim();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARS = /^[0-9+().\-\s]+$/;

function text(max: number, required: boolean) {
  const checks = [overwrite(oneLine), maxLength(max, "too_long")];
  return string({ error: "required" }).check(...checks, ...(required ? [minLength(1, "required")] : []));
}

function email(required: boolean) {
  return string({ error: "required" }).check(
    overwrite(oneLine),
    maxLength(FIELD_LIMITS.email, "too_long"),
    refine((v) => (v === "" ? !required : EMAIL.test(v)), { error: (i) => (i.input === "" ? "required" : "email") }),
  );
}

/** 7 to 15 digits (E.164 allows 15), written with digits, spaces, + ( ) . or -. */
const phone = string({ error: "required" }).check(
  overwrite(oneLine),
  minLength(1, "required"),
  maxLength(FIELD_LIMITS.phone, "too_long"),
  refine((v) => {
    const digits = v.replace(/\D/g, "").length;
    return PHONE_CHARS.test(v) && digits >= 7 && digits <= 15;
  }, "phone"),
);

/** A select or radio value: must be one of the options ("" only when not required). */
function choice(options: readonly string[], required: boolean) {
  return string({ error: "choose" }).check(
    refine((v) => (v === "" ? !required : options.includes(v)), "choose"),
  );
}

export function leadSchema(o: LeadOptions) {
  const message = string().check(overwrite(multiLine), maxLength(FIELD_LIMITS.message, "too_long"));
  const contact = strictObject({
    form: literal(FORM_NAMES.full),
    first_name: text(FIELD_LIMITS.name, true),
    last_name: text(FIELD_LIMITS.name, true),
    company: text(FIELD_LIMITS.company, false),
    email: email(true),
    phone,
    preferred_contact: choice(o.preferred, true),
    service: choice(o.service, true),
    industry: choice(o.industry, false),
    message,
    heard_about: choice(o.heard, false),
    reminders: boolean(),
  });
  const home = strictObject({
    form: literal(FORM_NAMES.short),
    name: text(FIELD_LIMITS.name, true),
    email: email(true),
    phone,
    service: choice(o.service, true),
    preferred_contact: choice(o.preferred, true),
    message,
  });
  const callback = strictObject({
    form: literal(FORM_NAMES.callback),
    name: text(FIELD_LIMITS.name, true),
    phone,
    service: choice(o.service, true),
    best_time: choice(o.bestTime, false),
  });
  return discriminatedUnion("form", [contact, home, callback]);
}

export type LeadSchema = ReturnType<typeof leadSchema>;
export type Lead = output<LeadSchema>;
export type LeadInput = input<LeadSchema>;
export type LeadOf<F extends FormName> = Extract<Lead, { form: F }>;

/** Field errors as `{ field: code }`, first error per field; codes outside the list become "required". */
export function fieldErrors(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  const out: Record<string, LeadErrorCode> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    if (key in out) continue;
    out[key] = (ERROR_CODES as readonly string[]).includes(issue.message) ? (issue.message as LeadErrorCode) : "required";
  }
  return out;
}
