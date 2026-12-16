"use client";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { gsap, MOTION_OK } from "@/components/motion/gsap";
import { Info } from "./Info";

export type Col<T> = { key: string; label: string; tip?: string; right?: boolean; className?: string; render: (r: T) => ReactNode };

function Detail({ children, closing, onGone, cols }: { children: ReactNode; closing: boolean; onGone: () => void; cols: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!; const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => { gsap.fromTo(el, { height: 0, opacity: 0 }, { height: "auto", opacity: 1, duration: 0.35, ease: "power3.out" }); });
    return () => mm.revert();
  }, []);
  useEffect(() => {
    if (!closing) return; const el = ref.current!; const mm = gsap.matchMedia(); let ran = false;
    mm.add(MOTION_OK, () => { ran = true; gsap.to(el, { height: 0, opacity: 0, duration: 0.25, ease: "power2.in", onComplete: onGone }); });
    if (!ran) onGone();
  }, [closing, onGone]);
  return <tr className="detail"><td className="detail" colSpan={cols}><div ref={ref} className="detail-inner">{children}</div></td></tr>;
}

/** Table with sticky header, hairlines, hover, expandable rows, edge-fade scroll and "new row" highlight. */
export function DataTable<T>({ cols, rows, rowKey, expand, newIds, label }: { cols: Col<T>[]; rows: T[]; rowKey: (r: T) => string | number; expand?: (r: T) => ReactNode; newIds?: Set<string | number>; label: string }) {
  const wrap = useRef<HTMLDivElement>(null); const [open, setOpen] = useState<Set<string | number>>(new Set()); const [closing, setClosing] = useState<Set<string | number>>(new Set());
  useEffect(() => {
    const el = wrap.current!; const upd = () => { el.dataset.fadeR = el.scrollLeft + el.clientWidth < el.scrollWidth - 2 ? "1" : "0"; el.dataset.fadeL = el.scrollLeft > 2 ? "1" : "0"; };
    upd(); el.addEventListener("scroll", upd, { passive: true }); const ro = new ResizeObserver(upd); ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => { el.removeEventListener("scroll", upd); ro.disconnect(); };
  }, []);
  const toggle = (k: string | number) => { if (open.has(k) && !closing.has(k)) setClosing((s) => new Set(s).add(k)); else setOpen((s) => new Set(s).add(k)); };
  const gone = (k: string | number) => { setOpen((s) => { const n = new Set(s); n.delete(k); return n; }); setClosing((s) => { const n = new Set(s); n.delete(k); return n; }); };
  return (
    <div ref={wrap} className="tbl-wrap" data-rows tabIndex={0} role="region" aria-label={label}>
      <table className="tbl">
        <thead><tr>{expand && <th aria-label="Expand" style={{ width: 44, paddingRight: 0 }} />}{cols.map((c) => <th key={c.key} className={c.right ? "right" : ""}><span className="inline-flex items-center gap-1.5">{c.label}{c.tip && <Info text={c.tip} size={16} label={`About ${c.label}`} />}</span></th>)}</tr></thead>
        <tbody>
          {rows.map((r) => {
            const k = rowKey(r); const isOpen = open.has(k); const isNew = newIds?.has(k);
            return (
              <Fragment key={k}>
                <Row isNew={!!isNew} className="row" onClick={(e) => { if (expand && !(e.target as HTMLElement).closest("a,button,select")) toggle(k); }}>
                  {expand && <td style={{ paddingRight: 0 }}><button type="button" onClick={() => toggle(k)} aria-expanded={isOpen && !closing.has(k)} aria-label="Show details" className="icon-btn" style={{ width: 28, height: 28 }}><svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ transition: "transform .25s", transform: isOpen && !closing.has(k) ? "rotate(90deg)" : "none" }} aria-hidden><path d="M4 2l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg></button></td>}
                  {cols.map((c) => <td key={c.key} className={`${c.right ? "right " : ""}${c.className ?? ""}`}>{c.render(r)}</td>)}
                </Row>
                {expand && isOpen && <Detail cols={cols.length + 1} closing={closing.has(k)} onGone={() => gone(k)}><div className="detail-body">{expand(r)}</div></Detail>}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Row({ children, isNew, className, onClick }: { children: ReactNode; isNew: boolean; className: string; onClick: (e: React.MouseEvent) => void }) {
  const ref = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    if (!isNew || !ref.current) return; const el = ref.current; const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      gsap.fromTo(el, { opacity: 0, y: -18 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" });
      gsap.fromTo(el, { backgroundColor: "var(--accent-soft)" }, { backgroundColor: "rgba(0,0,0,0)", duration: 2, ease: "power1.in", clearProps: "backgroundColor" });
    });
    return () => mm.revert();
  }, [isNew]);
  return <tr ref={ref} className={className} onClick={onClick}>{children}</tr>;
}
