import assert from "node:assert/strict";
import { parseTMS } from "../src/parser.ts";
import { stats } from "../src/stats.ts";

// Real TMS formatı ("|" = Tab). Müəllim adları anonimləşdirilib.
const grades = `Qiymət cədvəli

İl və semestr:  
(2026 - 2027) 1.Semestr
  

2026-2027 1. semester
Dərs kodu|N|M|L|Dərsin adı|AKTS|Qaib|SDF1|SDF2|SEM|TSI|SSI|ƏI|TI|ORT|IGB
BA 202|001|002||Menecment|7|2|10|10|||||| |
FIN 101|001|002||Maliyyə menecmenti|4|3|9|10|||||| |
FIN 335|001|002||Maliyyə bazarları|4|2|10|10|||||| |
FIN 339|001|||İnformasiya texnologiyaları (maliyyə üzrə)|3|4|20|20|||||| |
FIN 357|001|002||Yumşaq bacarıqlar|9|7|10|8|||||| |
MM 120|010|||Mülki müdafiə|3|6|20|20|||||| |
Cəmi akts: |30|Ortalama: ||`;
const journal = `Elektron jurnal

İl və semestr:  
2026 - 2027 ( 1 )
  

 |Kodu|Dərsin adı|Dərsin müəllimi|Kre.|Saat|Lim|+|q|%  |Fənnin şöbələrinin ümumi qaib göstəricisi
1|BA 202-məş|Menecment|A|2+2+0|30|7.5|22|2|4%|
2|BA 202|Menecment|A|2+2+0|30|7.5|26|0|4%|
3|FIN 101-məş|Maliyyə menecmenti|B|2+2+0|30|7.5|25|1|5%|
4|FIN 101|Maliyyə menecmenti|B|2+2+0|30|7.5|24|2|5%|
5|FIN 335-məş|Maliyyə bazarları|C|2+2+0|30|7.5|26|0|4%|
6|FIN 335|Maliyyə bazarları|C|2+2+0|30|7.5|23|2|4%|
7|FIN 339|İnformasiya texnologiyaları (maliyyə üzrə)|D|2+0+0|30|7.5|20|4|14%|
8|FIN 357-məş|Yumşaq bacarıqlar|E|2+4+0|60|15|49|3|8%|
9|FIN 357|Yumşaq bacarıqlar|E|2+4+0|30|7.5|22|4|8%|
10|MM 120|Mülki müdafiə|F|3+0+0|45|11.25|32|6|14%`;
const tab = (s: string) => s.replace(/\|/g, "\t");

for (const text of [`${grades}\n\n\n${journal}`, `${grades}\r\n${journal}`.replace(/\n/g, "\r\n")]) {
  const list = parseTMS(tab(text));
  assert.deepEqual(list.map(s => s.course_code), ["BA 202", "FIN 101", "FIN 335", "FIN 339", "FIN 357", "MM 120"]);
  assert.deepEqual(list.map(s => s.credit), [7, 4, 4, 3, 9, 3]);
  assert.deepEqual(list.map(s => s.pre_exam_score), [20, 19, 20, 40, 18, 40]);
  assert.ok(list.every(s => s.exam_score === undefined));
  const full = list.map(s => ({ lecture_hours: 0, seminar_hours: 0, lecture_limit: 0, seminar_limit: 0, lecture_absences: 0, seminar_absences: 0, ...s }));
  // Faizlər TMS-in "%" sütunu ilə eyni olmalıdır
  assert.deepEqual(full.map(s => stats(s as any).pct), [4, 5, 4, 14, 8, 14]);
  assert.equal(list[5].lecture_limit, 11.25);
  assert.equal(list[4].seminar_limit, 15);
  assert.equal(list[4].seminar_hours, 60);
}
assert.equal(parseTMS(tab(grades)).length, 6);
assert.equal(parseTMS(tab(journal)).length, 6);
console.log("Real format testi keçdi");
