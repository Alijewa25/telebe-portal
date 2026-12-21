import { useState } from "react";
import { db } from "./lib";

export default function Auth() {
  const [signup, setSignup] = useState(false);
  const [f, setF] = useState({ email: "", password: "", full_name: "", university: "BMU", other: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const input = (k: keyof typeof f, label: string, type = "text") => (
    <label className="block text-sm">{label}<input required type={type} minLength={k === "password" ? 8 : undefined} className="field" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} /></label>);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg("");
    const { email, password, full_name } = f;
    const university = f.university === "Digər" ? f.other : f.university;
    const { data, error } = signup
      ? await db.auth.signUp({ email, password, options: { data: { full_name, university } } })
      : await db.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setMsg(`Alınmadı: ${error.message}`);
    else if (!data.session) setMsg("Emailinizə gələn təsdiq linkinə klikləyin, sonra daxil olun.");
  }

  return (
    <main className="mx-auto max-w-sm space-y-5 px-4 py-16">
      <h1 className="text-3xl font-bold">Tələbə portalı</h1>
      <form onSubmit={submit} className="space-y-3">
        {signup && <>{input("full_name", "Ad və soyad")}
          <label className="block text-sm">Universitet<select className="field" value={f.university} onChange={e => setF({ ...f, university: e.target.value })}>
            {["BMU", "UNEC", "BDU", "ADA", "ADNSU", "Digər"].map(u => <option key={u}>{u}</option>)}</select></label>
          {f.university === "Digər" && input("other", "Universitetin adı")}</>}
        {input("email", "Email", "email")}
        {input("password", "Şifrə (ən azı 8 simvol)", "password")}
        {msg && <p role="alert" className="text-sm">{msg}</p>}
        <button disabled={busy} className="btn primary w-full">{signup ? "Qeydiyyatdan keç" : "Daxil ol"}</button>
      </form>
      <button className="text-sm underline" onClick={() => { setSignup(!signup); setMsg(""); }}>{signup ? "Hesabım var, daxil olum" : "Yeni hesab yaradım"}</button>
    </main>
  );
}
