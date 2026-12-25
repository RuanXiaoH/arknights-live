import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { calm } from './motion';

/** 一行放不下时可以按住左右拖的横条，松手后滑一小段；还有内容的一侧淡出。 */
export function Rail({
  label,
  wheel,
  value,
  class: cls = '',
  children,
}: {
  label: string;
  /** 滚轮也用来左右移动，只用在不会挡住页面滚动的地方。 */
  wheel?: boolean;
  /** 选中项（带 on 类）；换了以后滑到能完整看见的位置。 */
  value?: string;
  class?: string;
  children: ComponentChildren;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = host.current!;
    let drag: { x: number; left: number; px: number; t: number; v: number; moved: boolean } | null = null;
    let frame = 0;
    const edges = () => {
      const max = rail.scrollWidth - rail.clientWidth;
      rail.classList.toggle('can', max > 1);
      rail.classList.toggle('more-l', rail.scrollLeft > 1);
      rail.classList.toggle('more-r', rail.scrollLeft < max - 1);
    };
    const down = (e: PointerEvent) => {
      if (e.button || e.pointerType === 'touch' || !rail.classList.contains('can')) return;
      cancelAnimationFrame(frame);
      drag = { x: e.clientX, left: rail.scrollLeft, px: e.clientX, t: e.timeStamp, v: 0, moved: false };
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      if (!drag.moved) {
        if (Math.abs(e.clientX - drag.x) < 4) return;
        drag.moved = true;
        rail.setPointerCapture(e.pointerId);
        rail.classList.add('drag');
      }
      rail.scrollLeft = drag.left - (e.clientX - drag.x);
      const dt = e.timeStamp - drag.t;
      if (dt > 0) {
        drag.v = 0.6 * drag.v + (0.4 * (drag.px - e.clientX)) / dt;
        drag.px = e.clientX;
        drag.t = e.timeStamp;
      }
    };
    const up = (e: PointerEvent) => {
      if (!drag) return;
      const { moved, t } = drag;
      let v = e.timeStamp - t > 80 ? 0 : drag.v;
      drag = null;
      rail.classList.remove('drag');
      if (!moved) return;
      // 拖完松手不算点击。
      rail.addEventListener('click', stop, { capture: true, once: true });
      window.setTimeout(() => rail.removeEventListener('click', stop, true));
      if (calm()) return;
      let last = performance.now();
      const glide = (now: number) => {
        const dt = Math.min(40, now - last);
        last = now;
        rail.scrollLeft += v * dt;
        v *= 0.994 ** dt;
        if (!drag && Math.abs(v) > 0.02) frame = requestAnimationFrame(glide);
      };
      frame = requestAnimationFrame(glide);
    };
    const stop = (e: Event) => {
      e.stopPropagation();
      e.preventDefault();
    };
    const roll = (e: WheelEvent) => {
      if (e.ctrlKey || !rail.classList.contains('can')) return;
      e.preventDefault();
      cancelAnimationFrame(frame);
      rail.scrollLeft += e.deltaX || e.deltaY;
    };
    rail.addEventListener('scroll', edges);
    rail.addEventListener('pointerdown', down);
    rail.addEventListener('pointermove', move);
    rail.addEventListener('pointerup', up);
    rail.addEventListener('pointercancel', up);
    if (wheel) rail.addEventListener('wheel', roll, { passive: false });
    const size = new ResizeObserver(edges);
    size.observe(rail);
    if (rail.firstElementChild) size.observe(rail.firstElementChild);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
    };
  }, []);
  useEffect(() => {
    const rail = host.current!;
    const on = rail.querySelector('.on')?.getBoundingClientRect();
    if (!on) return;
    const view = rail.getBoundingClientRect();
    // 两侧各留出淡出的宽度。
    const left = on.left - view.left - 36,
      right = on.right - view.right + 36;
    if (left < 0 || right > 0) rail.scrollBy({ left: left < 0 ? left : right, behavior: calm() ? 'auto' : 'smooth' });
  }, [value]);
  return (
    <div ref={host} class={'rail ' + cls} role="group" aria-label={label} tabIndex={0}>
      <div class="rail-in">{children}</div>
    </div>
  );
}
