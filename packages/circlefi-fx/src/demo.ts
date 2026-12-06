import { FEEDS, supportedPairs, usdToAll, formatApprox } from "./index.js";

for (const f of FEEDS) console.log(f.name, (await supportedPairs(f)).join(" "));
for (const q of await usdToAll()) console.log(formatApprox(100, q), `[${q.source}${q.asOf ? " " + q.asOf.toISOString() : ""}]`);
