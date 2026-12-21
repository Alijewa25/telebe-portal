import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import nodemailer from "npm:nodemailer@6.9.16";

const env = (k: string) => Deno.env.get(k)!;
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
const esc = (s: string) => String(s ?? "").replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const pct = (s: any) => {
  const h = s.lecture_hours + s.seminar_hours;
  const q = (s.lecture_hours ? s.lecture_absences : 0) + (s.seminar_hours ? s.seminar_absences : 0);
  return h ? Math.ceil((q * 100) / h) : 0;
};

const grant = (list: any[]) => {
  const totals = list.map(s => (s.pre_exam_score == null || s.exam_score == null ? null : s.pre_exam_score + s.exam_score));
  if (totals.some(t => t != null && t < 51)) return "Təqaüd düşmür";
  if (!totals.length || totals.includes(null)) return "Ballar tam deyil";
  const min = Math.min(...(totals as number[]));
  return min >= 91 ? "Əlaçı" : min >= 71 ? "Zərbəçi" : "Adi";
};

const row = (s: any) =>
  `<tr><td style="padding:8px;border-bottom:1px solid #E5E5E0">${esc(s.course_code)} ${esc(s.name)}</td><td style="padding:8px;border-bottom:1px solid #E5E5E0"><b>${pct(s)}%</b></td></tr>`;

async function sendHtml(to: string, subject: string, html: string) {
  const user = Deno.env.get("GMAIL_USER");
  const pass = Deno.env.get("GMAIL_APP_PASSWORD");
  if (!user || !pass) return { ok: false, error: "GMAIL_USER və ya GMAIL_APP_PASSWORD təyin olunmayıb" };

  try {
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from: `Tələbə Portalı <${user}>`,
      to,
      subject,
      html,
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Gmail SMTP error:", msg);
    return { ok: false, error: `Gmail SMTP: ${msg}` };
  }
}

async function send(to: string, subject: string, rows: any[]) {
  const html = `<div style="font-family:sans-serif;color:#111110"><h2>${esc(subject)}</h2><table>${rows.map(row).join("")}</table></div>`;
  const r = await sendHtml(to, subject, html);
  return r.ok;
}

function formatRemaining(absences: number, limit: number) {
  const rem = Math.round((limit - absences) * 10) / 10;
  if (rem < 0) return `<span style="color:#991B1B;font-weight:600">Limit keçilib!</span>`;
  if (rem === 0) return `<span style="color:#92400E;font-weight:600">0 qayıb şansı qalıb</span>`;
  return `<span style="color:#57534E">${rem} qayıb şansı qalıb</span>`;
}

function buildReportHtml(profile: any, subjects: any[]) {
  const scored = subjects.filter(s => s.pre_exam_score != null && s.exam_score != null);
  const credits = subjects.reduce((a, s) => a + (s.credit || 0), 0);
  const sc = scored.reduce((a, s) => a + (s.credit || 0), 0);
  const gpa = sc ? (scored.reduce((a, s) => a + (s.pre_exam_score + s.exam_score) * s.credit, 0) / sc).toFixed(2) : "—";
  const grantStatus = grant(subjects);

  const sortedByRisk = [...subjects].sort((a, b) => pct(b) - pct(a));
  const riskiest = sortedByRisk[0];
  let summaryNote = "Bütün fənlər üzrə davamiyyət təhlükəsiz həddədir.";
  if (riskiest) {
    const rp = pct(riskiest);
    if (rp >= 25) {
      summaryNote = `Diqqət: <b>${esc(riskiest.name)}</b> (${esc(riskiest.course_code)}) fənnində qayıb faizi ${rp}%-dir (25% limiti keçilib).`;
    } else if (rp >= 20) {
      summaryNote = `Xəbərdarlıq: <b>${esc(riskiest.name)}</b> (${esc(riskiest.course_code)}) ən yüksək risk altındadır (${rp}%). Növbəti dərsləri buraxmaq olmaz.`;
    } else if (rp >= 12) {
      summaryNote = `Qeyd: <b>${esc(riskiest.name)}</b> (${esc(riskiest.course_code)}) fənnində qayıb faizi ${rp}%-ə çatıb, davamiyyətə diqqət edin.`;
    }
  }

  const rowsHtml = subjects
    .map(s => {
      const p = pct(s);
      const statusText = p >= 25 ? "Kəsilib (25%+)" : p >= 20 ? "Risk (20%+)" : p >= 12 ? "Diqqət" : "Təhlükəsiz";
      const statusColor = p >= 20 ? "#991B1B" : p >= 12 ? "#92400E" : "#166534";

      const lecHtml = s.lecture_hours
        ? `<div style="margin-bottom:4px"><span style="color:#57534E">Mühazirə:</span> <b style="font-variant-numeric:tabular-nums">${s.lecture_absences} / ${s.lecture_limit}</b> · ${formatRemaining(s.lecture_absences, s.lecture_limit)}</div>`
        : "";
      const semHtml = s.seminar_hours
        ? `<div><span style="color:#57534E">Məşğələ:</span> <b style="font-variant-numeric:tabular-nums">${s.seminar_absences} / ${s.seminar_limit}</b> · ${formatRemaining(s.seminar_absences, s.seminar_limit)}</div>`
        : "";
      const attendanceHtml = lecHtml || semHtml ? `${lecHtml}${semHtml}` : `<span style="color:#78716C">Jurnal yoxdur</span>`;

      const pre = s.pre_exam_score != null ? s.pre_exam_score : "—";
      const ex = s.exam_score != null ? s.exam_score : "—";
      const total = s.pre_exam_score != null && s.exam_score != null ? Math.round((s.pre_exam_score + s.exam_score) * 10) / 10 : "—";
      const scoresHtml = `<div style="font-variant-numeric:tabular-nums;font-size:12px;color:#111110">Giriş: <b>${pre}</b> · İmtahan: <b>${ex}</b> · Cəmi: <b>${total}</b></div>`;

      return `
        <tr>
          <td style="padding:12px 8px;border-bottom:1px solid #E5E5E0;vertical-align:top">
            <div style="font-weight:600;color:#111110;font-size:14px">${esc(s.name)}</div>
            <div style="font-size:12px;color:#57534E;margin-top:2px">${esc(s.course_code)} · ${s.credit} kredit</div>
            <div style="margin-top:6px">${scoresHtml}</div>
          </td>
          <td style="padding:12px 8px;border-bottom:1px solid #E5E5E0;vertical-align:top;font-size:12px">
            ${attendanceHtml}
          </td>
          <td style="padding:12px 8px;border-bottom:1px solid #E5E5E0;vertical-align:top;text-align:right;white-space:nowrap">
            <div style="font-size:18px;font-weight:700;font-variant-numeric:tabular-nums;color:#111110">${p}%</div>
            <div style="font-size:12px;font-weight:600;color:${statusColor};margin-top:2px">${statusText}</div>
          </td>
        </tr>`;
    })
    .join("");

  return `
    <div style="font-family:Inter,system-ui,sans-serif;background:#FFFFFF;color:#111110;padding:24px;max-width:720px;margin:0 auto">
      <div style="border-bottom:2px solid #111110;padding-bottom:12px;margin-bottom:20px">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#57534E">${esc(profile.university || "Tələbə Portalı")}</div>
        <h1 style="margin:4px 0 0;font-size:20px;font-weight:600">${esc(profile.full_name || "Tələbə")} — Cari Hesabat</h1>
      </div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:20px;border-bottom:1px solid #E5E5E0">
        <tr>
          <td style="padding:8px 0"><div style="font-size:11px;color:#57534E;text-transform:uppercase">ÜOMG</div><div style="font-size:22px;font-weight:700;font-variant-numeric:tabular-nums">${gpa}</div></td>
          <td style="padding:8px 0"><div style="font-size:11px;color:#57534E;text-transform:uppercase">Təqaüd</div><div style="font-size:18px;font-weight:600">${esc(grantStatus)}</div></td>
          <td style="padding:8px 0"><div style="font-size:11px;color:#57534E;text-transform:uppercase">Ümumi kredit</div><div style="font-size:22px;font-weight:700;font-variant-numeric:tabular-nums">${credits}</div></td>
        </tr>
      </table>
      <div style="border-left:2px solid #111110;padding:8px 12px;margin-bottom:20px;background:#FDFDFB;font-size:13px;color:#111110">
        ${summaryNote}
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;text-align:left">
        <thead>
          <tr style="border-bottom:1px solid #111110;font-size:11px;text-transform:uppercase;color:#57534E">
            <th style="padding:8px">Fənn və ballar</th>
            <th style="padding:8px">Davamiyyət və qalan şans</th>
            <th style="padding:8px;text-align:right">Nəticə</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>`;
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const authHeader = req.headers.get("Authorization");
    const secret = req.headers.get("x-secret");
    const body = await req.json().catch(() => ({}));

    if (body.report) {
      if (!authHeader) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });
      const token = authHeader.replace(/^Bearer\s+/i, "");
      const { data: userData, error: userErr } = await db.auth.getUser(token);
      if (userErr || !userData?.user) return new Response(JSON.stringify({ error: userErr?.message || "unauthorized" }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });

      const uid = userData.user.id;
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || env("SUPABASE_SERVICE_ROLE_KEY");
      const userDb = createClient(env("SUPABASE_URL"), anonKey, {
        global: { headers: { Authorization: authHeader } },
      });

      const [profRes, subjRes] = await Promise.all([
        userDb.from("profiles").select("*").eq("id", uid).maybeSingle(),
        userDb.from("subjects").select("*").order("created_at"),
      ]);

      if (subjRes.error) {
        return new Response(JSON.stringify({ error: `Fənlər oxunmadı: ${subjRes.error.message}` }), {
          status: 500,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }

      const profile = profRes.data;
      const subjects = subjRes.data || [];

      const to = profile?.email || userData.user.email;
      if (!to) return new Response(JSON.stringify({ error: "Email tapılmadı" }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });

      const result = await sendHtml(to, "Tələbə Portalı — Cari Hesabat", buildReportHtml(profile || {}, subjects));
      if (!result.ok) return new Response(JSON.stringify({ error: result.error }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
      return new Response(JSON.stringify({ ok: true }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    const isServiceRole = authHeader === `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}`;
    if (secret !== env("CRON_SECRET") && !isServiceRole) return new Response("forbidden", { status: 401, headers: cors });

    if (body.cron) {
      const { data: profiles, error } = await db.from("profiles").select("*, subjects(*)");
      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
      let sentCount = 0;
      for (const p of profiles || []) {
        if (!p.email || !p.subjects?.length) continue;
        const risky = p.subjects.filter((s: any) => pct(s) >= 15);
        if (!risky.length) continue;
        const res = await sendHtml(p.email, "Tələbə Portalı — Avtomatik Qayıb Xəbərdarlığı", buildReportHtml(p, risky));
        if (res.ok) sentCount++;
        await new Promise(r => setTimeout(r, 600));
      }
      return new Response(JSON.stringify({ ok: true, sent: sentCount }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (body.weekly) {
      const { data, error } = await db.from("profiles").select("email, subjects(*)").eq("weekly_email_enabled", true);
      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
      for (const p of data) {
        if (p.subjects.length) {
          await send(p.email, "Həftəlik davamiyyət hesabatı", p.subjects);
          await new Promise(r => setTimeout(r, 600));
        }
      }
    } else {
      const { data: s } = await db.from("subjects").select("*, profiles(email, warning_email_enabled)").eq("id", body.id).single();
      if (!s) return new Response("ok", { headers: cors });
      if (pct(s) < 20) await db.from("subjects").update({ warned: false }).eq("id", s.id);
      else if (s.profiles.warning_email_enabled) {
        // əvvəlcə işarələ ki, eyni xəbərdarlıq iki dəfə getməsin
        const { data: claimed } = await db.from("subjects").update({ warned: true }).eq("id", s.id).eq("warned", false).select();
        if (claimed?.length && !(await send(s.profiles.email, "Qayıb xəbərdarlığı: 20% həddi", [s])))
          await db.from("subjects").update({ warned: false }).eq("id", s.id);
      }
    }

    return new Response("ok", { headers: cors });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
