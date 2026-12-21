alter table public.subjects
  add column lecture_present int not null default 0,
  add column seminar_present int not null default 0,
  alter column pre_exam_score type numeric(4,1),
  alter column exam_score type numeric(4,1);
