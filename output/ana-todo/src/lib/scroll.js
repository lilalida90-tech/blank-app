// ตัวกลางให้ทุกส่วนเลื่อนหน้าผ่าน Lenis (ถ้าเปิดอยู่)
export const scroller = { lenis: null };

export function scrollTop() {
  if (scroller.lenis) scroller.lenis.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo(0, 0);
}

export function scrollToEl(el, offset = -110) {
  if (!el) return;
  if (scroller.lenis) scroller.lenis.scrollTo(el, { offset });
  else window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + offset });
}
