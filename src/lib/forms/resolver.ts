import type { FieldErrors, FieldValues, Resolver } from "react-hook-form";
import { fieldErrors, type LeadSchema } from "./schema";

/**
 * React Hook Form resolver for the lead schema: the same check the server runs.
 * Valid → the parsed values (trimmed, spaces collapsed). Invalid → one error per
 * field whose `message` is an error code (`required`, `email`, …); the form turns the
 * code into text from `forms.labels.errors` in content/site.json.
 *
 * Written here instead of `@hookform/resolvers/zod`, which brings the whole Zod core
 * into the browser (about 20 KB gzip more on the three form pages).
 */
export function leadResolver<V extends FieldValues>(schema: LeadSchema): Resolver<V> {
  return async (values) => {
    const result = schema.safeParse(values);
    if (result.success) return { values: result.data as unknown as V, errors: {} };
    const errors: Record<string, { type: string; message: string }> = {};
    for (const [field, code] of Object.entries(fieldErrors(result.error.issues))) {
      errors[field] = { type: "validate", message: code };
    }
    return { values: {}, errors: errors as FieldErrors<V> };
  };
}
