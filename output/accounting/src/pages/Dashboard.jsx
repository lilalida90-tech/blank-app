import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import AllocHelp from "./AllocHelp.jsx";
import {
  monthReport, allocation, apStatus, advStatus, vouchers, catSummary, isCash, num, money,
  monthOf, monthLabel, addMonth, todayISO, MONTHS_S, thaiDate, partyOf, STATUS, UNCAT
} from "../core/logic.js";
import { withOverdue, shortDate, cyclesOf } from "../core/site.js";

const short = (v) => {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
  if (a >= 1e3) return (v / 1e3).toFixed(a >= 1e4 ? 0 : 1) + "K";
  return String(Math.round(v));
};
const mLabel = (ym) => { const [y, m] = ym.split("-").map(Number); return `${MONTHS_S[m - 1]} ${String(y + 543).slice(2)}`; };

export default function Dashboard() {
  const { entries, cfg, role, go } = useApp();
  const latest = useMemo(() => [...new Set(entries.map((e) => monthOf(e.date)))].sort().pop() || monthOf(todayISO()), [entries]);
  const [ym, setYm] = useState(latest);
  const [sites, setSites] = useState(null);
  const [logs, setLogs] = useState(null);

  useEffect(() => {
    const be = backend();
    const a = be.watchCol("site_projects", setSites, () => setSites([]));
    const b = be.watchCol("site_logs", setLogs, () => setLogs([]));
    return () => { a(); b(); };
  }, []);

  const r = useMemo(() => monthReport(entries, cfg, ym, "ALL"), [entries, cfg, ym]);
  const prev = useMemo(() => monthReport(entries, cfg, addMonth(ym, -1), "ALL"), [entries, cfg, ym]);
  const al = useMemo(() => allocation(entries, cfg, ym), [entries, cfg, ym]);
  const apOpen = useMemo(() => [...apStatus(entries).values()].filter((a) => a.left > 0), [entries]);
  const advOpen = useMemo(() => [...advStatus(entries, cfg).values()].filter((a) => a.left > 0), [entries, cfg]);
  const pending = useMemo(() => {
    const out = [];
    for (const [no, ls] of vouchers(entries)) {
      const s = ls[0].status;
      if (role === "approver" ? s === "checked" : s === "wait" || s === "rejected" || s === "checked") out.push({ no, e: ls[0], total: ls.reduce((t, x) => t + num(x.rec) + num(x.paid), 0) });
    }
    return out.reverse();
  }, [entries, role]);

  // 12 เดือนล่าสุดถึงเดือนที่เลือก
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => addMonth(ym, i - 11)), [ym]);
  const series = useMemo(() => months.map((m) => {
    let rec = 0, paid = 0;
    for (const e of entries) if (isCash(e) && monthOf(e.date) === m) { rec += num(e.rec); paid += num(e.paid); }
    return { m, rec, paid };
  }), [entries, months]);
  const firstData = series.findIndex((s) => s.rec || s.paid);
  const shown = firstData < 0 ? series.slice(-6) : series.slice(Math.min(firstData, 6));

  const cats = useMemo(() => catSummary(entries, cfg, ym).filter((c) => c.mPaid > 0 && !c.cat.startsWith("หมวด 1")).sort((a, b) => b.mPaid - a.mPaid), [entries, cfg, ym]);
  const topCats = cats.slice(0, 6);
  const otherPaid = cats.slice(6).reduce((s, c) => s + c.mPaid, 0);
  if (otherPaid > 0) topCats.push({ cat: "อื่น ๆ", mPaid: otherPaid });

  const siteRows = useMemo(() => {
    if (!sites || !logs) return null;
    return sites.filter((p) => p.active !== false).map((p) => {
      const all = withOverdue(logs.filter((l) => l.projectId === p.id), p);
      // เดือนปัจจุบัน + หน้างานที่ตัดรอบแล้ว = นับตามรอบปัจจุบัน (ตั้งแต่วันถัดจากวันตัดรอบล่าสุดถึงวันนี้) ตรงกับใบพิมพ์ "รอบปัจจุบัน"
      const cur = ym === monthOf(todayISO()) && (p.cutoffs || []).length ? cyclesOf(p).find((c) => c.current) : null;
      const inM = cur ? all.filter((l) => l.date >= cur.from) : all.filter((l) => monthOf(l.date) === ym);
      const last = all.length ? all[all.length - 1].date : "";
      return { p, visits: inM.length, over: inM.filter((l) => l.isOver).length, last, from: cur ? cur.from : "" };
    }).sort((a, b) => (b.last || "").localeCompare(a.last || ""));
  }, [sites, logs, ym]);

  const delta = (cur, old) => (old ? Math.round(((cur - old) / Math.abs(old)) * 100) : null);
  const dRec = delta(r.rec, prev.rec), dPaid = delta(r.paid, prev.paid);
  const net = r.rec - r.paid;

  return (
    <div className="dash">
      <div className="filters dash-filters">
        <div className="inline">
          <button className="btn ghost sm" onClick={() => setYm((m) => addMonth(m, -1))} aria-label="เดือนก่อน">◀</button>
          <b className="dash-month">{monthLabel(ym)}</b>
          <button className="btn ghost sm" onClick={() => setYm((m) => addMonth(m, 1))} aria-label="เดือนถัดไป">▶</button>
          {ym !== latest && <button className="btn ghost sm" onClick={() => setYm(latest)}>เดือนล่าสุด</button>}
        </div>
        <span className="muted small">{cfg.biz.name}</span>
      </div>

      <section className="dash-hero">
        <img className="hero-img" src="./img/dashboard.jpg" alt="" aria-hidden="true" />
        <div className="dash-hero-in">
          <div className="dash-hero-title">
            <h1 className="hl"><span className="accent">ภาพรวม</span><br />{monthLabel(ym)}</h1>
            <button className="btn ghost sm" onClick={() => go("approve")}>{role === "approver" ? "รอคุณอนุมัติ" : "ค้างในขั้นตอน"} <b>{pending.length}</b> ใบ →</button>
          </div>
          <div className="glass"><div className="lbl">คงเหลือสุทธิเดือนนี้</div><div className="val">{money(net)}</div><div className="sub">{localStorage.getItem("rep-cum") === "1" ? `ยอดเงินยกไป ${money(r.end)}` : "เฉพาะเดือนนี้"}</div></div>
          <div className="glass"><div className="lbl">รับเดือนนี้</div><div className="val">{money(r.rec)}</div><div className="sub">{dRec != null && `${dRec >= 0 ? "▲" : "▼"} ${Math.abs(dRec)}% · `}เดือนก่อน {money(prev.rec)}</div></div>
          <div className="glass"><div className="lbl">จ่ายเดือนนี้</div><div className="val">{money(r.paid)}</div><div className="sub">{dPaid != null && `${dPaid >= 0 ? "▲" : "▼"} ${Math.abs(dPaid)}% · `}เดือนก่อน {money(prev.paid)}</div></div>
        </div>
      </section>

      <div className="dash-grid">
        <section className="card">
          <h3>รับ – จ่าย รายเดือน</h3>
          <BarsChart data={shown} active={ym} onPick={setYm} />
        </section>

        <section className="card">
          <h3>ค่าใช้จ่ายตามหมวด · {monthLabel(ym)}</h3>
          {topCats.length === 0 ? <p className="muted">ยังไม่มีค่าใช้จ่ายเดือนนี้</p> : <HBars rows={topCats} />}
        </section>

        <section className="card">
          <h3>แบ่งยอดสะสม</h3>
          <AllocHelp cfg={cfg} />
          <div className="alloc-tiles">
            {al.rows.map((p) => (
              <div key={p.name} className="alloc-tile">
                <div className="muted small">{p.name} {num(p.pct)}%</div>
                <div className="kpi-v sm">{p.cum == null ? money(p.month) : money(p.cum)}</div>
                <div className="muted small">{p.cum == null ? "ส่วนแบ่งเดือนนี้" : `เดือนนี้ ${p.month >= 0 ? "+" : ""}${money(p.month)}`}</div>
                {p.spent > 0 && <div className="small warn-t">เดือนนี้จ่ายจากกองนี้ {money(p.spent)}</div>}
              </div>
            ))}
          </div>
          <div className="dash-mini">
            <div><span className="muted small">AP ค้างจ่าย</span><b>{money(apOpen.reduce((s, a) => s + a.left, 0))}</b><span className="muted small">{apOpen.length} ใบ</span></div>
            <div><span className="muted small">เงินทดรองค้างเคลียร์</span><b>{money(advOpen.reduce((s, a) => s + a.left, 0))}</b><span className="muted small">{advOpen.length} ใบ</span></div>
          </div>
        </section>

        <section className="card">
          <div className="row-between"><h3>เอกสารรออนุมัติ</h3>{pending.length > 0 && <button className="btn ghost sm" onClick={() => go("approve")}>ดูทั้งหมด</button>}</div>
          {pending.length === 0 ? <p className="muted">🎉 ไม่มีเอกสารค้าง</p> : (
            <ul className="dash-list">
              {pending.slice(0, 6).map(({ no, e, total }) => (
                <li key={no}>
                  <button onClick={() => go("approve", { doc: no })}>
                    <span className={`badge t-${e.type}`}>{e.type}</span>
                    <span className="grow"><b>{no}</b> <span className="muted small">{thaiDate(e.date)} · {partyOf(e) || e.desc}</span></span>
                    <span className={`status ${STATUS[e.status].cls}`}>{STATUS[e.status].label}</span>
                    <b className="num">{money(total)}</b>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card span-all">
          <div className="row-between"><h3>🏗️ งานรับเหมา · {monthLabel(ym)}</h3><button className="btn ghost sm" onClick={() => go("site")}>ไปหน้างานรับเหมา</button></div>
          {!siteRows ? <p className="muted">กำลังโหลด…</p> : siteRows.length === 0 ? <p className="muted">ยังไม่มีหน้างาน</p> : (
            <div className="table-wrap">
              <table className="tbl">
                <thead><tr><th>หน้างาน</th><th>ประเภทงาน</th><th className="num">เข้าหน้างาน (เดือน/รอบปัจจุบัน)</th><th className="num">เกินกำหนด</th><th>ล่าสุด</th></tr></thead>
                <tbody>
                  {siteRows.map(({ p, visits, over, last, from }) => (
                    <tr key={p.id}>
                      <td><b>{p.name}</b></td><td className="muted">{p.jobType || "-"}</td>
                      <td className="num">{visits} ครั้ง{from && <div className="muted small">รอบ {shortDate(from)} – ปัจจุบัน</div>}</td>
                      <td className="num">{over > 0 ? <span className="warn-t">⚠ {over} วัน</span> : "-"}</td>
                      <td>{last ? shortDate(last) : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Kpi({ label, v, d, sub }) {
  return (
    <div className="card kpi">
      <div className="muted small">{label}</div>
      <div className="kpi-v">{money(v)}</div>
      <div className="muted small">{d != null && <span className="delta">{d >= 0 ? "▲" : "▼"} {Math.abs(d)}% </span>}{sub}</div>
    </div>
  );
}

// ---------- กราฟแท่งคู่ รับ/จ่าย รายเดือน (SVG + tooltip + ตาราง) ----------
function BarsChart({ data, active, onPick }) {
  const wrap = useRef(null);
  const [w, setW] = useState(560);
  const [tip, setTip] = useState(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width)));
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);
  const H = 220, L = 44, R = 8, T = 10, B = 26;
  const max = Math.max(1, ...data.flatMap((d) => [d.rec, d.paid]));
  const step = niceStep(max / 4);
  const top = Math.ceil(max / step) * step;
  const band = (w - L - R) / data.length;
  const bw = Math.min(22, (band - 10) / 2);
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const ticks = []; for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v);
  const bar = (x, v, cls, d, key) => {
    const h = Math.max(0, y(0) - y(v));
    const rr = Math.min(4, h);
    // ปลายแท่งมน 4px ฐานเหลี่ยม
    const path = h <= 0 ? "" : `M${x},${y(0)} V${y(v) + rr} Q${x},${y(v)} ${x + rr},${y(v)} H${x + bw - rr} Q${x + bw},${y(v)} ${x + bw},${y(v) + rr} V${y(0)} Z`;
    return <path key={key} d={path} className={cls} />;
  };
  return (
    <div ref={wrap} className="chart" onPointerLeave={() => setTip(null)}>
      <div className="legend"><span><i className="sw sw-1" />รับ</span><span><i className="sw sw-2" />จ่าย</span></div>
      <svg width={w} height={H} role="img" aria-label="กราฟรับจ่ายรายเดือน">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={w - R} y1={y(t)} y2={y(t)} className="grid" />
            <text x={L - 6} y={y(t) + 4} className="axis" textAnchor="end">{short(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = L + band * i + band / 2;
          return (
            <g key={d.m} className={d.m === active ? "on" : ""}>
              {bar(cx - bw - 1, d.rec, "s1", d, "r")}
              {bar(cx + 1, d.paid, "s2", d, "p")}
              <text x={cx} y={H - 8} className={`axis ${d.m === active ? "axis-on" : ""}`} textAnchor="middle">{mLabel(d.m)}</text>
              <rect x={L + band * i} y={T} width={band} height={H - T - B + 4} className="hit" tabIndex={0}
                aria-label={`${monthLabel(d.m)} รับ ${money(d.rec)} จ่าย ${money(d.paid)}`}
                onPointerMove={(ev) => { const b = wrap.current.getBoundingClientRect(); setTip({ d, x: ev.clientX - b.left, y: ev.clientY - b.top }); }}
                onFocus={() => setTip({ d, x: cx, y: 40 })} onBlur={() => setTip(null)}
                onClick={() => onPick(d.m)} />
            </g>
          );
        })}
      </svg>
      {tip && (
        <div className="tip" style={{ left: Math.min(tip.x + 12, w - 170), top: Math.max(0, tip.y - 70) }}>
          <div className="tip-h">{monthLabel(tip.d.m)}</div>
          <div><i className="key k1" /><b>{money(tip.d.rec)}</b> รับ</div>
          <div><i className="key k2" /><b>{money(tip.d.paid)}</b> จ่าย</div>
          <div className="muted small">สุทธิ {money(tip.d.rec - tip.d.paid)}</div>
        </div>
      )}
      <details className="tview">
        <summary>ดูเป็นตาราง</summary>
        <table className="tbl"><thead><tr><th>เดือน</th><th className="num">รับ</th><th className="num">จ่าย</th><th className="num">สุทธิ</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.m}><td>{monthLabel(d.m)}</td><td className="num">{money(d.rec)}</td><td className="num">{money(d.paid)}</td><td className="num">{money(d.rec - d.paid)}</td></tr>)}</tbody>
        </table>
      </details>
      <p className="muted small">กดที่เดือนในกราฟเพื่อดูเดือนนั้น · ไม่นับ AP และ CL (ยังไม่ใช่เงินเข้าออกจริง)</p>
    </div>
  );
}
function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

// ---------- แท่งแนวนอน หมวดค่าใช้จ่าย (ชุดเดียว ไม่มี legend มีตัวเลขกำกับ) ----------
function HBars({ rows }) {
  const max = Math.max(...rows.map((r) => r.mPaid));
  const total = rows.reduce((s, r) => s + r.mPaid, 0);
  const clean = (c) => (c === UNCAT ? "ยังไม่จัดหมวด" : c.replace(/^หมวด \d+: /, "").replace(/^ค่าใช้จ่ายบริหาร \((.*)\)$/, "$1").replace(/^ต้นทุน(บริการ)? \((.*)\)$/, "$2"));
  return (
    <ul className="hbars">
      {rows.map((r) => (
        <li key={r.cat} title={`${r.cat}: ${money(r.mPaid)} บาท`}>
          <span className="hb-l">{clean(r.cat)}</span>
          <span className="hb-track"><span className="hb-bar" style={{ width: `${(r.mPaid / max) * 100}%` }} /></span>
          <span className="hb-v">{money(r.mPaid)}<span className="muted small"> {Math.round((r.mPaid / total) * 100)}%</span></span>
        </li>
      ))}
    </ul>
  );
}
