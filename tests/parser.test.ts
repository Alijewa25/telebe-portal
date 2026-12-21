import assert from "node:assert/strict";
import { parseTMS } from "../src/parser.ts";
const t = (...c: (string | number)[]) => c.join("\t");
// SÜNİ nümunə: öz TMS mətninizlə əvəz edin
const grades = ["Qiymət cədvəli",
  t("Dərs kodu","N","M","L","Dərsin adı","AKTS","Qaib","SDF1","SDF2","SEM","TSI","SSI","ƏI","TI","ORT","IGB"),
  t("BA 202",1,1,0,"Menecment",7,2,8,9,10,7,8,"","","",""),
  t("FIN 357",1,1,0,"Maliyyə",9,0,"7,5",8,9,8,8,30,"","",""),
  "Cəmi akts: 16"].join("\n");
const journal = ["Elektron jurnal",
  t("No","Kodu","Dərsin adı","Dərsin müəllimi","Kre.","Saat","Lim","+","q","%"),
  t(1,"BA 202","Menecment","A",5,30,7,10,2,7),
  t(2,"BA 202-məş","Menecment","B",5,15,3,"++++","qq",14)].join("\n");

const [ba, fin] = parseTMS(`${grades}\n\n\n${journal}`);
assert.equal(ba.credit, 7); assert.equal(ba.pre_exam_score, 42); assert.equal(ba.exam_score, undefined);
assert.equal(ba.lecture_absences, 2); assert.equal(ba.seminar_absences, 2); assert.equal(ba.seminar_present, 4);
assert.equal(ba.teacher, "A, B");
assert.equal(fin.pre_exam_score, 40.5); assert.equal(fin.exam_score, 30); assert.equal(fin.lecture_hours, undefined);
assert.equal(parseTMS(grades)[0].lecture_hours, undefined);
assert.equal(parseTMS(journal)[0].credit, undefined);
assert.equal(parseTMS(`${journal}\n${grades}`)[0].credit, 7);
console.log("Parser testləri keçdi");
