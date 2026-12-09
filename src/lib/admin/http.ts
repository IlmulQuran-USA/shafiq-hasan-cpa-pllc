/** Every admin response that carries data or a session: never stored by anyone. */
export const NO_STORE = { "cache-control": "private, no-store" } as const;

/** Where a signed-out or timed-out staff member is sent. */
export const TIMED_OUT = "/admin/login?notice=timed-out";
