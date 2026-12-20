import type { Where } from "payload";

// The menu is shared across languages. English falls back to Finnish,
// so an English-only page would leave a blank link in the Finnish menu.
export const menuPages = {
  _status: { equals: "published" },
  hidden: { equals: false },
  "title.fi": { exists: true },
  "path.fi": { exists: true },
} satisfies Where;
