import { Fragment } from "react";
import { splitTodos } from "@/lib/content/rules";
import { Todo } from "./todo";

/** Renders a content string, showing each {{TODO: …}} as a yellow marker. In production
 *  mode the content gate guarantees no TODO is left in visible text. */
export function ContentText({ text }: { text: string }) {
  return (
    <>
      {splitTodos(text).map((s, i) =>
        s.kind === "todo" ? <Todo key={i}>{s.value}</Todo> : <Fragment key={i}>{s.value}</Fragment>,
      )}
    </>
  );
}
