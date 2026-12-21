import type { Draft } from "./lib.ts";

const KINDS = [["lecture"], ["seminar"]] as const;

export function stats(s: Draft, add = { lecture: 0, seminar: 0 }) {
  let q = 0, hours = 0, over = false, near = false;
  for (const [k] of KINDS) {
    const h = s[`${k}_hours`], lim = s[`${k}_limit`], a = s[`${k}_absences`] + add[k];
    if (!h) continue;
    q += a; hours += h;
    if (lim && a > lim) over = true;
    if (lim && lim - a <= 1) near = true;
  }
  const pct = hours ? Math.ceil((q * 100) / hours) : 0;
  const [label, color] = over || pct > 25 ? ["Kəsilir", "#EF4444"] : pct >= 20 || near ? ["Riskli", "#F59E0B"] : ["Təhlükəsiz", "#10B981"];
  return { pct, label, color };
}

