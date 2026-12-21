import { useEffect, useState, ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import Auth from "./Auth";
import { db, Subject, Draft, KINDS, stats, grant } from "./lib";
import { parseTMS, Patch } from "./parser";

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>();
  useEffect(() => {
    db.auth.getSession().then(r => setSession(r.data.session));
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <p className="p-8">Yüklənir…</p>;
  return session ? <Portal key={session.user.id} uid={session.user.id} /> : <Auth />;
}

const Modal = ({ title, close, children }: { title: string; close: () => void; children: ReactNode }) => (
  <div className="fixed inset-0 z-10 grid place-items-center overflow-auto bg-black/40 p-4">
    <div role="dialog" aria-label={title} className="w-full max-w-lg space-y-3 rounded-lg bg-white p-5">
      <div className="flex justify-between"><h2 className="font-bold">{title}</h2><button onClick={close} aria-label="Bağla">✕</button></div>
      {children}
    </div>
  </div>
);

const Dot = ({ color }: { color: string }) => <span className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />;

function Portal({ uid }: { uid: string }) {
  const [list, setList] = useState<Subject[] | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [modal, setModal] = useState<"" | "import" | "manual" | "mail">("");
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [reportState, setReportState] = useState<"idle" | "sending" | "sent">("idle");
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const aiPrompt = `Sənə atdığım elektron jurnal və ya qiymət cədvəli məlumatını (şəkil və ya mətn) heç bir əlavə izah, markdown və ya kod bloku (\`\`\`) olmadan yalnız TAB (\\t) ilə ayrılmış xam mətn kimi qaytar.

1) Elektron jurnal varsa, ilk sətir "Elektron jurnal" olsun, sonra hər sətir bu 8 sütundan ibarət olsun (TAB ilə ayrılmış):
KOD\\tFənnin adı\\tMüəllim\\tKredit\\tSaat\\tLimit\\tİştirak_sayı\\tQayıb_sayı
Qeyd: Məşğələ dərsidirsə, fənnin adının sonuna "(-məş)" əlavə et. Məsələn:
BA 202\\tMenecment\\tXatirə Yusifova\\t7\\t30\\t7.5\\t26\\t0
BA 202\\tMenecment (-məş)\\tXatirə Yusifova\\t7\\t30\\t7.5\\t24\\t2

2) Qiymət cədvəli varsa, ilk sətir "Qiymət cədvəli" olsun, sonra hər sətir bu 14 sütundan ibarət olsun (TAB ilə ayrılmış, boş xanalar boş qalsın):
KOD\\t\\t\\t\\tFənnin adı\\tAKTS\\t\\tSDF1\\tSDF2\\tSEM\\tTSI\\tSSI\\tƏI\\tTI`;

  async function copyAiPrompt() {
    try {
      await navigator.clipboard.writeText(aiPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      setError("Kopyalama mümkün olmadı.");
    }
  }

  async function load() {
    const [s, p] = await Promise.all([db.from("subjects").select("*").order("created_at"), db.from("profiles").select("*").eq("id", uid).single()]);
    if (s.error || p.error) return setError("Məlumat yüklənmədi. Səhifəni yeniləyin.");
    setList(s.data); setProfile(p.data);
  }
  useEffect(() => { load(); }, []);

  async function patch(id: string, change: Partial<Subject>) {
    setList(l => l!.map(s => s.id === id ? { ...s, ...change } : s));
    const { error } = await db.from("subjects").update(change).eq("id", id);
    if (error) { setError("Dəyişiklik saxlanılmadı."); load(); }
  }
  const done = () => { setModal(""); setText(""); setError(""); };
  async function add(row: Draft) {
    const { error } = await db.from("subjects").insert({ ...row, user_id: uid });
    if (error) return setError("Saxlanılmadı. Rəqəmləri yoxlayın.");
    done(); load();
  }
  async function importRows(rows: Patch[]) {
    if (!rows.length) return setError("Fənn tapılmadı. Cədvəli başlığı ilə birlikdə yapışdırın.");
    let failed = 0;
    for (const row of rows) {
      const old = list!.find(s => s.course_code === row.course_code);
      const { name, ...rest } = row; // mövcud fənnin adı (redaktə edilmiş ola bilər) saxlanılır
      const { error } = old ? await db.from("subjects").update(rest).eq("id", old.id)
        : await db.from("subjects").insert({ ...row, name: name || row.course_code, user_id: uid });
      if (error) failed++;
    }
    await load();
    if (failed) setError(`${failed} fənn saxlanılmadı. Yenidən cəhd edin.`); else done();
  }
  async function remove(s: Subject) {
    if (!confirm(`${s.name} silinsin?`)) return;
    const { error } = await db.from("subjects").delete().eq("id", s.id);
    if (error) setError("Silinmədi."); else load();
  }
  async function toggle(key: string, value: boolean) {
    const { error } = await db.from("profiles").update({ [key]: value }).eq("id", uid);
    if (error) setError("Seçim saxlanılmadı."); else setProfile({ ...profile, [key]: value });
  }
  async function sendReport() {
    if (reportState !== "idle") return;
    setError("");
    setReportState("sending");
    const { error } = await db.functions.invoke("notify", { body: { report: true } });
    if (error) {
      let msg = error.message || "Hesabat göndərilmədi. Yenidən cəhd edin.";
      try {
        const body = await (error as any).context?.json?.();
        if (body?.error) msg = body.error;
      } catch { /* ignore */ }
      setError(msg);
      setReportState("idle");
      return;
    }
    setReportState("sent");
    setTimeout(() => setReportState("idle"), 10000);
  }
  function manual(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), t = (k: string) => String(f.get(k) ?? "").trim(), n = (k: string) => Number(f.get(k));
    const code = t("course_code").toUpperCase();
    if (list!.some(s => s.course_code === code)) return setError("Bu kodla fənn artıq var.");
    add({ course_code: code, name: t("name"), teacher: t("teacher"), credit: n("credit"), lecture_hours: n("lecture_hours"), seminar_hours: n("seminar_hours"),
      lecture_limit: n("lecture_limit"), seminar_limit: n("seminar_limit"), lecture_absences: 0, seminar_absences: 0 });
  }

  if (!list) return <p className="p-8">{error || "Yüklənir…"}</p>;
  const scored = list.filter(s => s.pre_exam_score != null && s.exam_score != null);
  const credits = list.reduce((a, s) => a + s.credit, 0);
  const sc = scored.reduce((a, s) => a + s.credit, 0);
  const gpa = sc ? (scored.reduce((a, s) => a + (s.pre_exam_score! + s.exam_score!) * s.credit, 0) / sc).toFixed(2) : "—";

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-8 sm:py-10">
      <nav className="flex flex-wrap items-end justify-between gap-4 border-b border-[#111110] pb-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-widest text-stone-500">{profile.university}</p>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-[#111110]">{profile.full_name}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {list.length > 0 && (
            <>
              <button
                type="button"
                className="btn"
                disabled={reportState !== "idle"}
                onClick={sendReport}
              >
                {reportState === "sending" ? "Göndərilir..." : reportState === "sent" ? "Emailinizə göndərildi" : "Hesabatı emailimə göndər"}
              </button>
              <button type="button" className="btn" onClick={() => setModal("manual")}>Fənn əlavə et</button>
              <button type="button" className="btn primary" onClick={() => setModal("import")}>TMS-dən idxal et</button>
            </>
          )}
          <button type="button" className="btn" onClick={() => setModal("mail")}>Bildirişlər</button>
          <button type="button" className="btn" onClick={() => db.auth.signOut()}>Çıxış</button>
        </div>
      </nav>
      {error && <p role="alert" className="border-l-2 border-[#111110] bg-stone-100 px-3 py-2 text-sm text-[#111110]">{error}</p>}
      {!list.length ? (
        <section className="space-y-4 border-b border-[#E5E5E0] py-20 text-center">
          <h2 className="text-xl font-semibold text-[#111110]">Hələ fənniniz yoxdur</h2>
          <div className="flex flex-col justify-center gap-2 sm:flex-row">
            <button type="button" className="btn primary" onClick={() => setModal("import")}>TMS cədvəlini kopyala-yapışdır</button>
            <button type="button" className="btn" onClick={() => setModal("manual")}>İlk fənni əl ilə əlavə et</button>
          </div>
        </section>
      ) : <>
        <section className="flex flex-wrap items-baseline justify-between gap-x-12 gap-y-4 border-b border-[#E5E5E0] pb-6">
          <div className="flex flex-wrap items-baseline gap-x-12 gap-y-4">
            <div>
              <span className="block text-[11px] font-medium uppercase tracking-wider text-stone-500">ÜOMG</span>
              <span className="num text-4xl font-semibold tracking-tight text-[#111110]">{gpa}</span>
            </div>
            <div>
              <span className="block text-[11px] font-medium uppercase tracking-wider text-stone-500">Təqaüd</span>
              <span className="text-2xl font-medium tracking-tight text-[#111110]">{grant(list)}</span>
            </div>
            <div>
              <span className="block text-[11px] font-medium uppercase tracking-wider text-stone-500">Ümumi kredit</span>
              <span className="num text-2xl font-medium tracking-tight text-[#111110]">{credits}</span>
            </div>
          </div>
          <p className="num text-xs text-stone-500">{list.length} fənn üzrə cari jurnal</p>
        </section>

        <section className="divide-y divide-[#E5E5E0] border-b border-[#E5E5E0] bg-white">
          <div className="hidden grid-cols-12 gap-4 border-b border-[#111110] px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-stone-500 lg:grid">
            <div className="col-span-4">Fənn</div>
            <div className="col-span-5">Davamiyyət (qayıb / limit)</div>
            <div className="col-span-3 text-right">Nəticə və ballar</div>
          </div>

          {list.map(s => {
            const st = stats(s);
            const hasHours = s.lecture_hours + s.seminar_hours > 0;
            const statusTone = st.pct >= 20 ? "text-red-800" : st.pct >= 12 ? "text-amber-800" : "text-emerald-800";
            return (
              <article key={s.id} className="grid grid-cols-1 gap-4 px-3 py-4 lg:grid-cols-12 lg:items-start">
                {/* Sol: Fənnin adı, kodu, kredit, müəllim */}
                <div className="min-w-0 lg:col-span-4">
                  <input
                    key={s.name}
                    aria-label="Dərsin adı"
                    className="w-full truncate border-b border-transparent bg-transparent text-base font-semibold text-[#111110] hover:border-[#E5E5E0] focus:border-[#111110] focus:outline-none"
                    defaultValue={s.name}
                    onBlur={e => { const v = e.target.value.trim(); if (!v) e.target.value = s.name; else if (v !== s.name) patch(s.id, { name: v }); }}
                  />
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-stone-500">
                    <span className="num font-medium text-stone-700">{s.course_code}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <input
                        key={s.credit}
                        type="number"
                        min={0}
                        max={60}
                        aria-label="Kredit"
                        className="num w-8 border-b border-transparent bg-transparent text-center font-medium text-stone-700 hover:border-[#E5E5E0] focus:border-[#111110] focus:outline-none"
                        defaultValue={s.credit}
                        onBlur={e => { const v = Math.min(60, Math.max(0, Math.round(+e.target.value))); e.target.value = String(v); if (v !== s.credit) patch(s.id, { credit: v }); }}
                      />
                      kredit
                    </span>
                    {s.teacher && <><span>·</span><span className="truncate">{s.teacher}</span></>}
                  </p>
                  <p className="num mt-1 text-[11px] text-stone-400">
                    Ortalamada çəki: {credits ? (s.credit * 100 / credits).toFixed(1) : 0}%
                  </p>
                </div>

                {/* Orta: Mühazirə və Məşğələ */}
                <div className="space-y-3 lg:col-span-5">
                  {!hasHours && <p className="text-xs text-stone-400">Jurnal yoxdur</p>}
                  {KINDS.map(([k, title]) => {
                    const h = s[`${k}_hours`], a = s[`${k}_absences`];
                    if (!h) return null;
                    const next = stats(s, { lecture: 0, seminar: 0, [k]: 2 });
                    const set = (d: number) => patch(s.id, { [`${k}_absences`]: Math.min(h, Math.max(0, a + d)) });
                    return (
                      <div key={k} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs">
                            <span className="font-medium text-stone-600">{title}: </span>
                            <span className="num font-semibold text-[#111110]">{a} / {s[`${k}_limit`]}</span>
                            <span className="num ml-2 text-stone-400">({s[`${k}_present`] ?? 0} iştirak · {h} s)</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label="Bir qayıbı sil"
                              onClick={() => set(-1)}
                              className="num rounded-none border border-[#E5E5E0] bg-white px-2 py-0.5 text-xs font-medium text-[#111110] transition hover:border-[#111110]"
                            >
                              -1
                            </button>
                            <button
                              type="button"
                              onClick={() => set(1)}
                              className="num rounded-none border border-[#E5E5E0] bg-white px-2 py-0.5 text-xs font-medium text-[#111110] transition hover:border-[#111110]"
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              onClick={() => set(2)}
                              className="num rounded-none border border-[#111110] bg-[#111110] px-2 py-0.5 text-xs font-medium text-[#FDFDFB] transition hover:bg-stone-800"
                            >
                              +2
                            </button>
                          </div>
                        </div>
                        <details className="text-[11px] text-stone-500">
                          <summary className="cursor-pointer select-none hover:text-[#111110]">Növbəti dərsə getməsəm?</summary>
                          <p className="num mt-1 pl-2 text-stone-700">
                            <Dot color={next.color} /> {next.pct}% — {next.label}
                          </p>
                        </details>
                      </div>
                    );
                  })}
                </div>

                {/* Sağ: Faiz, Status, Ballar, Sil */}
                <div className="flex flex-col items-start justify-between gap-3 lg:col-span-3 lg:items-end">
                  <div className="flex w-full items-baseline justify-between lg:justify-end lg:gap-3">
                    {hasHours ? (
                      <>
                        <span className={`text-xs font-medium ${statusTone}`}>
                          <Dot color={st.color} /> {st.label}
                        </span>
                        <span className="num text-2xl font-semibold leading-none text-[#111110]">{st.pct}%</span>
                      </>
                    ) : (
                      <span className="text-xs text-stone-400">—</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                    {([["pre_exam_score", "Giriş"], ["exam_score", "İmtahan"]] as const).map(([k, label]) => (
                      <label key={k} className="flex items-center gap-1 text-xs text-stone-600">
                        <span>{label}</span>
                        <input
                          key={String(s[k])}
                          type="number"
                          step="0.1"
                          min={0}
                          max={50}
                          placeholder="—"
                          className="num w-12 rounded-none border border-[#E5E5E0] bg-[#FDFDFB] px-1.5 py-0.5 text-right text-xs font-medium text-[#111110] focus:border-[#111110] focus:outline-none"
                          defaultValue={s[k] ?? ""}
                          onBlur={e => { const v = e.target.value === "" ? null : Math.round(Math.min(50, Math.max(0, +e.target.value)) * 10) / 10; e.target.value = String(v ?? ""); if (v !== s[k]) patch(s.id, { [k]: v }); }}
                        />
                      </label>
                    ))}
                    <button
                      type="button"
                      onClick={() => remove(s)}
                      className="ml-1 text-xs text-stone-400 underline decoration-stone-300 underline-offset-2 transition hover:text-red-800 hover:decoration-red-800"
                    >
                      Sil
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </>}
      {modal && <Modal title={{ import: "TMS cədvəlini yapışdırın", manual: "Yeni fənn", mail: "Email bildirişləri" }[modal]} close={() => { setModal(""); setError(""); }}>
        {error && <p role="alert" className="text-sm font-bold">{error}</p>}
        {modal === "import" && <>
          <div className="space-y-2 border border-[#E5E5E0] bg-[#FDFDFB] p-3 text-xs text-stone-600">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#111110]">AI köməkçisi</span>
              <button
                type="button"
                onClick={copyAiPrompt}
                className="btn px-2.5 py-1 text-xs"
              >
                {copiedPrompt ? "Kopyalandı ✓" : "Promptu kopyala"}
              </button>
            </div>
            <p className="leading-relaxed">
              Bu promptu kopyalayıb ChatGPT/Gemini-ə yapışdırın və elektron jurnalın/dərs cədvəlinin ya şəklini (screenshot), ya da kopyaladığınız mətnini atın. AI-ın verdiyi cavabı aşağıdakı xana yapışdırın.
            </p>
          </div>
          <textarea rows={8} className="field num" value={text} onChange={e => setText(e.target.value)} placeholder="Qiymət cədvəli və/və ya Elektron jurnal" />
          <button className="btn primary" onClick={() => importRows(parseTMS(text))}>Cədvəli idxal et</button></>}
        {modal === "manual" && <form onSubmit={manual} className="grid grid-cols-2 gap-2">
          {[["course_code", "Fənn kodu"], ["name", "Dərsin adı"], ["teacher", "Müəllim"], ["credit", "Kredit"], ["lecture_hours", "Mühazirə saatı"], ["lecture_limit", "Mühazirə limiti"], ["seminar_hours", "Məşğələ saatı"], ["seminar_limit", "Məşğələ limiti"]].map(([k, label], i) => (
            <label key={k} className="text-xs">{label}<input name={k} required={i !== 2} type={i > 2 ? "number" : "text"} step="any" min={0} className="field" /></label>))}
          <button className="btn primary col-span-2">Fənni əlavə et</button></form>}
        {modal === "mail" && [["weekly_email_enabled", "Həftəlik hesabat: bazar günü, 20:00"], ["warning_email_enabled", "Qayıb 20%-ə çatanda xəbərdarlıq"]].map(([k, label]) => (
          <label key={k} className="flex justify-between gap-3 text-sm">{label}<input type="checkbox" role="switch" className="accent-black" checked={profile[k]} onChange={e => toggle(k, e.target.checked)} /></label>))}
      </Modal>}
    </main>
  );
}
