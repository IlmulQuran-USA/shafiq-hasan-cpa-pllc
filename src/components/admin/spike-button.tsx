"use client";

import { useState } from "react";

export function SpikeButton() {
  const [n, setN] = useState(0);
  return (
    <button type="button" className="adm-spike" data-testid="spike" onClick={() => setN(n + 1)}>
      clicked {n}
    </button>
  );
}
