import { createClient } from "@supabase/supabase-js";
export const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

export type Subject = { id: string; course_code: string; name: string; teacher: string; credit: number;
  lecture_hours: number; seminar_hours: number; lecture_limit: number; seminar_limit: number;
  lecture_absences: number; seminar_absences: number; pre_exam_score: number | null; exam_score: number | null;
  lecture_present?: number; seminar_present?: number };
export type Draft = Omit<Subject, "id" | "pre_exam_score" | "exam_score">;
export const KINDS = [["lecture", "Mühazirə"], ["seminar", "Məşğələ"]] as const;

export { stats } from "./stats";
export function grant(list: Subject[]) {
  const totals = list.map(s => s.pre_exam_score == null || s.exam_score == null ? null : s.pre_exam_score + s.exam_score);
  if (totals.some(t => t != null && t < 51)) return "Təqaüd düşmür";
  if (!totals.length || totals.includes(null)) return "Ballar tam deyil";
  const min = Math.min(...(totals as number[]));
  return min >= 91 ? "Əlaçı" : min >= 71 ? "Zərbəçi" : "Adi";
}
