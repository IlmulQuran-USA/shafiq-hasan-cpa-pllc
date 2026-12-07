/** Missing information, preview mode only: yellow "[what is needed]" (docs/03-CONTENT.md). */
export function Todo({ children }: { children: string }) {
  return <mark className="todo">[{children}]</mark>;
}
