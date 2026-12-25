import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

/** 系统里关掉了动画时，所有过渡直接到终点。 */
export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const EASE = 'cubic-bezier(.16, 1, .3, 1)';
const easeOut = (t: number) => 1 - (1 - t) ** 4;

/** 一组数值从当前位置平滑走到新目标；首次从 0 开始，settled 时首次直接就位。 */
export function useTween(target: number[], ms = 700, delay = 0, settled = false): number[] {
  const now = useRef<number[]>(settled || calm() ? target : target.map(() => 0));
  const [, tick] = useState(0);
  const key = target.join();
  useEffect(() => {
    // 窗口在后台时动画不走，直接给最终数字。
    if (calm() || document.hidden) {
      now.current = target;
      tick((n) => n + 1);
      return;
    }
    const from = target.map((_, i) => now.current[i] ?? 0);
    const start = performance.now() + delay;
    let frame = 0;
    const step = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / ms));
      const k = easeOut(p);
      now.current = target.map((v, i) => (p === 1 ? v : from[i] + (v - from[i]) * k));
      tick((n) => n + 1);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key]);
  return target.map((_, i) => now.current[i] ?? 0);
}

/** 内容出现后的一小段时间为真，入场动画只在这段时间里挂上，之后显示隐藏不会重播。 */
export function useEntering(ms = 1600) {
  const [on, set] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => set(false), ms);
    return () => window.clearTimeout(timer);
  }, []);
  return on;
}

/** 元素宽度，随窗口变化。 */
export function useWidth<T extends HTMLElement>() {
  const host = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = host.current!;
    const observer = new ResizeObserver(() => {
      if (node.clientWidth) setWidth(node.clientWidth);
    });
    observer.observe(node);
    if (node.clientWidth) setWidth(node.clientWidth);
    return () => observer.disconnect();
  }, []);
  return [host, width] as const;
}

/**
 * 子元素（带 data-k）换位时滑到新位置，新来的淡入。
 * 用换位前后的序号算位移，窗口缩放不会影响。
 */
export function useShuffle<T extends HTMLElement>(order: string[]) {
  const host = useRef<T>(null);
  const before = useRef<string[] | undefined>(undefined);
  const key = order.join('|');
  useLayoutEffect(() => {
    const prev = before.current;
    before.current = order;
    if (!prev || !host.current || calm()) return;
    const nodes = [...host.current.children] as HTMLElement[];
    nodes.forEach((node, i) => {
      const was = prev.indexOf(node.dataset.k ?? '');
      const slot = nodes[was];
      if (was < 0 || !slot)
        node.animate(
          [
            { opacity: 0, transform: 'translateY(14px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 480, delay: 160 + i * 25, easing: EASE, fill: 'backwards' },
        );
      else if (was !== i)
        node.animate(
          [
            { transform: `translate(${slot.offsetLeft - node.offsetLeft}px, ${slot.offsetTop - node.offsetTop}px)` },
            { transform: 'none' },
          ],
          { duration: 640, easing: EASE },
        );
    });
  }, [key]);
  return host;
}
