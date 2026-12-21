import type { Subject } from "./lib";
export type Patch = Partial<Subject> & { course_code: string };

const CODE = /^([A-ZƏÖÜÇŞĞİ]{2,5})\s?-?(\d{3})/;
const low = (s: string) => s.toLocaleLowerCase("az");
const num = (s = "") => { const n = parseFloat(s.replace(",", ".")); return Number.isFinite(n) ? n : null; };
const clamp = (n: number) => Math.min(50, Math.max(0, Math.round(n * 10) / 10));

export function parseTMS(text: string): Patch[] {
  const out = new Map<string, Patch>();
  let section: "grades" | "journal" | null = null;
  for (const line of text.split(/\r?\n/)) {
    const l = low(line);
    if (l.includes("cəmi akts")) continue;
    if (l.includes("qiymət cədvəli") || /\bakts\b/.test(l)) section = "grades";
    if (l.includes("elektron jurnal") || /\tlim\t/.test(l)) section = "journal";
    const c = line.split("\t").map(x => x.trim()); // boş xanalar saxlanılır
    const at = c.findIndex(x => CODE.test(x));
    if (at < 0) continue;
    const r = c.slice(at);
    const [, letters, digits] = r[0].match(CODE)!;
    const code = `${letters} ${digits}`;
    const s: Patch = out.get(code) ?? { course_code: code };
    const clean = (name = "") => name.replace(/\s*\(?-\s*məş\S*\)?/i, "");
    // başlıq kopyalanmayıbsa: jurnalda koddan sonra dərsin adı (mətn) gəlir
    const kind = section ?? (/\p{L}{3}/u.test(r[1] ?? "") ? "journal" : "grades");

    if (kind === "grades") {
      // kod, N, M, L, ad, AKTS, Qaib, SDF1, SDF2, SEM, TSI, SSI, ƏI, TI
      const akts = num(r[5]);
      if (akts == null) continue;
      s.credit = Math.round(akts);
      if (r[4]) s.name = clean(r[4]);
      const parts = r.slice(7, 12).map(x => num(x)).filter(x => x != null);
      if (parts.length) s.pre_exam_score = clamp(parts.reduce((a, b) => a! + b!, 0)!);
      const exam = num(r[13]) ?? num(r[12]); // TI (təkrar) varsa, ƏI-ni əvəz edir
      if (exam != null) s.exam_score = clamp(exam);
    } else {
      // kod, ad, müəllim, Kre, Saat, Lim, +, q  (Kre. götürülmür)
      const [, name, teacher = "", , hours, lim, plus = "", q = ""] = r;
      if (!num(hours)) continue;
      const k = /-\s*məş|məşğələ/.test(low(`${r[0]} ${name}`)) ? "seminar" : "lecture";
      const count = (v: string, mark: RegExp) => /^\d/.test(v) ? Math.round(num(v)!) : (v.match(mark) ?? []).length;
      s.name ||= clean(name);
      if (teacher && !s.teacher?.includes(teacher)) s.teacher = s.teacher ? `${s.teacher}, ${teacher}` : teacher;
      s[`${k}_hours`] = (s[`${k}_hours`] ?? 0) + Math.round(num(hours)!);
      s[`${k}_limit`] = (s[`${k}_limit`] ?? 0) + (num(lim) ?? 0); // 7.5 və 11.25 yuvarlaqlaşdırılmır
      s[`${k}_present`] = (s[`${k}_present`] ?? 0) + count(plus, /\+/g);
      s[`${k}_absences`] = (s[`${k}_absences`] ?? 0) + count(q, /q/gi);
    }
    out.set(code, s);
  }
  return [...out.values()];
}
