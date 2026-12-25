import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { S, save, useStore, vDate } from "../lib/store.js";
import { today, pd, addD, thL, thD, z, daysTo, DAYEN, MONEN } from "../lib/util.js";
import { useMedia } from "../lib/hooks.js";
import { todosOn, byTime, closed, PR, PRI, quickAdd, setDone, setStatus, moveLate, openEditor } from "../legacy/legacy.js";
import Book from "./Book.jsx";
import PageHead from "./PageHead.jsx";
import { T, useLang } from "../lib/i18n.js";

export default function TodoBook() {
  useStore();
  const [date, setDateRaw] = useState(() => vDate.todo || today());
  const setDate = (d) => { vDate.todo = d; setDateRaw(d); };
  const single = useMedia("(max-width: 899px)");
  const book = useRef(null);
  const t = today();
  const list = todosOn(date), dn = list.filter(closed).length;

  return (
    <section className="todo-page">
      <PageHead k="todo">
        <p className="phead-note">{T(date === t ? "{a}/{b} งานเสร็จวันนี้" : "{a}/{b} งานเสร็จ", { a: dn, b: list.length })}</p>
      </PageHead>
      <div className="book-bar glass frost">
        <button type="button" className="btn-round" onClick={() => book.current?.turn(-1)} aria-label="วันก่อน">‹</button>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value || today())} aria-label="เลือกวัน" />
        <button type="button" className="btn-round" onClick={() => book.current?.turn(1)} aria-label="วันถัดไป">›</button>
        {date !== t && <button type="button" className="btn-pill" onClick={() => setDate(t)}>กลับวันนี้</button>}
        <span className="book-hint">{single ? "ปัดซ้าย-ขวาเพื่อพลิกหน้า" : "กดลูกศรมุมหน้าเพื่อพลิก"}</span>
      </div>
      <Book
        ref={book}
        spreadKey={date}
        single={single}
        onTurn={(dir) => setDate(addD(date, dir))}
        labels={{ prev: "วันก่อน", next: "วันถัดไป", prevShort: "วันก่อน", nextShort: "วันถัดไป" }}
        left={<DayPage date={date} />}
        right={<NotesPage date={date} />}
      />
    </section>
  );
}

function DayPage({ date }) {
  const t = today(), d = pd(date);
  const en = useLang() === "en";
  const items = todosOn(date).sort(byTime);
  const late = date === t ? S.todo.items.filter((x) => !closed(x) && x.date && x.date < t).sort((a, b) => (a.date < b.date ? -1 : 1)) : [];
  return (
    <div className="pg">
      <div className="pg-head">
        <span className="pg-num">{z(d.getDate())}</span>
        <div>
          <p className="pg-en">{DAYEN[d.getDay()]}, {MONEN[d.getMonth()]}</p>
          <p className="pg-th">{en ? d.getDate() + " " + MONEN[d.getMonth()] + " " + d.getFullYear() : thL(date)}{date === t ? T(" · วันนี้") : ""}</p>
        </div>
      </div>
      <QuickAdd date={date} />
      {items.length ? (
        <ul className="tasks">{items.map((x) => <Task key={x.id} x={x} />)}</ul>
      ) : (
        <p className="pg-empty">ยังไม่มีงานของวันนี้ เขียนงานแรกลงไปได้เลย</p>
      )}
      {late.length > 0 && (
        <div className="late">
          <div className="late-h">
            <h3>ค้างจากวันก่อน <small>{late.length}</small></h3>
            <button type="button" className="btn-pill sm" onClick={moveLate}>ย้ายมาวันนี้ทั้งหมด</button>
          </div>
          <ul className="tasks">{late.map((x) => <Task key={x.id} x={x} late />)}</ul>
        </div>
      )}
      <button type="button" className="pg-more" onClick={() => openEditor("todo", null, { date })}>+ เพิ่มแบบละเอียด (เวลา หมวด โน้ต)</button>
    </div>
  );
}

function QuickAdd({ date }) {
  const [v, setV] = useState("");
  const [p, setP] = useState(PRI[0]);
  return (
    <form
      className="qadd"
      onSubmit={(e) => {
        e.preventDefault();
        if (!v.trim()) return;
        quickAdd("todo", v.trim(), date, p);
        setV("");
        setP(PRI[0]);
      }}
    >
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder="งานใหม่… กด Enter" aria-label="งานใหม่" required />
      <select value={p} onChange={(e) => setP(e.target.value)} aria-label="ความด่วน">
        {PRI.map((x) => <option key={x} value={x}>{T(x)}</option>)}
      </select>
      <button type="submit" className="btn-ink">เพิ่ม</button>
    </form>
  );
}

const STS = [["กำลังทำ", "กำลังทำ"], ["เลื่อน", "เลื่อน"], ["เสร็จสิ้น", "เสร็จ"], ["ยกเลิก", "ยกเลิก"]];

function Task({ x, late }) {
  const reduce = useReducedMotion();
  const [burst, setBurst] = useState(0);
  const [open, setOpen] = useState(false);
  const done = closed(x);
  const toggle = (e) => {
    const c = e.target.checked;
    setDone("todo", x.id, c);
    if (c && !reduce) setBurst(Date.now());
  };
  const tags = [];
  if (x.time) tags.push([x.time, ""]);
  if (PR(x)) tags.push([x.priority, "r"]);
  if (x.cat && x.cat !== "ทั่วไป") tags.push([x.cat, "g"]);
  if (x.status && !["ยังไม่เริ่ม", "เสร็จสิ้น"].includes(x.status)) tags.push([x.status, ""]);
  if (late) tags.push([T("{d} · เลยมา {a} วัน", { d: thD(x.date), a: -daysTo(x.date) }), "r"]);
  return (
    <li className={"task" + (done ? " done" : "")}>
      <span className="tick">
        <input type="checkbox" checked={!!x.done} onChange={toggle} aria-label={T("ทำ “{a}” เสร็จแล้ว", { a: x.text })} />
        {burst ? <LeafBurst key={burst} /> : null}
      </span>
      <div className="task-b">
        <button type="button" className="task-t" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <span className="ink" translate="no">{x.text}</span>
        </button>
        {tags.length > 0 && <div className="task-tags">{tags.map(([l, c], i) => <span key={i} className={"tag " + c}>{l}</span>)}</div>}
        {open && (
          <div className="task-more">
            {x.note && <p className="task-note" translate="no">{x.note}</p>}
            {!x.done && (
              <div className="task-sts">
                {STS.map(([v, l]) => (
                  <button key={v} type="button" className={x.status === v ? "on" : ""} onClick={() => setStatus("todo", x.id, v)}>{l}</button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <button type="button" className="task-edit" onClick={() => openEditor("todo", x.id)} aria-label={T("แก้ไข {a}", { a: x.text })}>✎</button>
    </li>
  );
}

function LeafBurst() {
  const leaves = useMemo(() => Array.from({ length: 5 }, (_, i) => {
    const a = ((-90 + (i - 2) * 40 + (Math.random() - 0.5) * 22) * Math.PI) / 180, d = 24 + Math.random() * 18;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: (Math.random() - 0.5) * 260, c: i % 2 ? "#8DB48A" : "#4f7d4c" };
  }), []);
  return (
    <span className="burst" aria-hidden="true">
      {leaves.map((l, i) => (
        <motion.svg
          key={i}
          viewBox="0 0 12 12"
          className="leaflet"
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.4, rotate: 0 }}
          animate={{ x: l.x * 1.4, y: [0, l.y, l.y + 18], opacity: [1, 1, 0], scale: 1, rotate: l.r }}
          transition={{ duration: 0.8, ease: [0.2, 0.8, 0.4, 1] }}
        >
          <path d="M1 11C1 5 5 1 11 1C11 7 7 11 1 11Z" fill={l.c} />
          <path d="M1.5 10.5L8 4" stroke="#F6EFDF" strokeWidth=".7" />
        </motion.svg>
      ))}
    </span>
  );
}

function NotesPage({ date }) {
  const ref = useRef(null);
  const saved = S.todo.notes[date] || "";
  const [v, setV] = useState(saved);
  useEffect(() => { setV(S.todo.notes[date] || ""); }, [date]);
  useEffect(() => { if (document.activeElement !== ref.current) setV(saved); }, [saved]);
  const list = todosOn(date), dn = list.filter(closed).length;
  return (
    <div className="pg notes">
      <div className="pg-head">
        <div>
          <p className="pg-title">Notes</p>
          <p className="pg-th">{T("โน้ตของวัน · {a}", { a: thD(date) })}</p>
        </div>
      </div>
      <textarea
        ref={ref}
        className="lined"
        value={v}
        onChange={(e) => {
          const val = e.target.value;
          setV(val);
          if (val) S.todo.notes[date] = val; else delete S.todo.notes[date];
          save("todo");
        }}
        placeholder="จดความคิด ไอเดีย หรือเรื่องที่อยากจำของวันนี้"
        aria-label="โน้ตของวัน"
      />
      <p className="pg-foot">
        <span>{T("ทำแล้ว {a}/{b}", { a: dn, b: list.length })}</span>
        <span className="hand">{list.length && dn === list.length ? "ครบแล้ว เก่งมาก" : "ค่อยๆ ทำไปทีละอย่างนะ"}</span>
      </p>
    </div>
  );
}
