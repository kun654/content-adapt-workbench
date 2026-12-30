"use client";

import { useEffect, useRef } from "react";
import {
  easeOutQuart,
  formatCountUpValue,
  type CountUpFormatOptions,
} from "./count-up-format";

export type CountUpState = "idle" | "running" | "done";

export type CountUpNumberProps = CountUpFormatOptions & {
  value: number;
  /** 动画时长；按需求默认 2000ms。 */
  durationMs?: number;
  className?: string;
  /** 加在可见数字文本上的 testid；外层只承担动画状态与宽度占位。 */
  testId?: string;
};

const DEFAULT_DURATION_MS = 2000;
/** 元素进入视口前提前触发，避免用户滚动到数字时先看到目标值再跳回 0。 */
const VIEWPORT_ROOT_MARGIN = "0px 0px 120px 0px";

export function CountUpNumber({
  value,
  decimals,
  grouping,
  compact,
  signed,
  prefix,
  suffix,
  durationMs = DEFAULT_DURATION_MS,
  className,
  testId,
}: CountUpNumberProps) {
  const targetText = formatCountUpValue(value, {
    decimals,
    grouping,
    compact,
    signed,
    prefix,
    suffix,
  });
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = containerRef.current;
    const visible = element?.querySelector<HTMLElement>("[data-count-up-value]");
    if (!element || !visible) return;

    const effectOptions: CountUpFormatOptions = {
      decimals,
      grouping,
      compact,
      signed,
      prefix,
      suffix,
    };
    const duration = Math.max(0, durationMs);
    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    element.dataset.countUpState = "idle";
    visible.textContent = targetText;

    if (
      value === 0 ||
      duration === 0 ||
      reduceMotion ||
      typeof IntersectionObserver === "undefined"
    ) {
      element.dataset.countUpState = "done";
      return;
    }

    let frame = 0;
    let started = false;

    const run = () => {
      if (started) return;
      started = true;
      element.dataset.countUpState = "running";
      visible.textContent = formatCountUpValue(0, effectOptions);
      const startedAt = performance.now();

      const tick = (now: number) => {
        const progress = Math.min(1, (now - startedAt) / duration);
        if (progress >= 1) {
          visible.textContent = targetText;
          element.dataset.countUpState = "done";
          return;
        }
        visible.textContent = formatCountUpValue(
          value * easeOutQuart(progress),
          effectOptions,
        );
        frame = requestAnimationFrame(tick);
      };

      frame = requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          run();
        }
      },
      { rootMargin: VIEWPORT_ROOT_MARGIN, threshold: 0 },
    );
    observer.observe(element);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [compact, decimals, durationMs, grouping, prefix, signed, suffix, targetText, value]);

  return (
    <span
      ref={containerRef}
      data-target={targetText}
      data-count-up-state="idle"
      className={`count-up-number inline-grid ${className ?? ""}`}
    >
      <span
        aria-hidden="true"
        data-testid={testId}
        data-count-up-value=""
        className="col-start-1 row-start-1"
      >
        {targetText}
      </span>
      <span className="sr-only">{targetText}</span>
    </span>
  );
}
