"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/lib/motion";
import {
  defaultTypedDelay,
  defaultTypedSpeed,
  typedCharacters,
  typedDuration,
  typedSlice,
  typedVisibleCount,
} from "@/lib/typed-text";

type TypedTextProps = {
  text: string;
  speed?: number;
  delay?: number;
  className?: string;
};

export function useTypedText(text: string, speed = defaultTypedSpeed, delay = defaultTypedDelay) {
  const length = typedCharacters(text).length;
  const reduced = usePrefersReducedMotion();
  const [typed, setTyped] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const started = useRef(false);
  const frame = useRef(0);
  const origin = useRef(0);
  const node = useRef<HTMLSpanElement>(null);
  const count = reduced || skipped ? length : typed;

  useEffect(() => {
    started.current = false;
    origin.current = 0;
    if (reduced) return;

    const finish = () => {
      setSkipped(true);
      setTyped(length);
      cancelAnimationFrame(frame.current);
    };

    const tick = (now: number) => {
      if (!origin.current) origin.current = now;
      const next = typedVisibleCount(length, now - origin.current, speed, delay, false, false);
      setTyped(next);
      if (next < length) frame.current = requestAnimationFrame(tick);
    };

    const start = () => {
      if (started.current) return;
      started.current = true;
      origin.current = 0;
      frame.current = requestAnimationFrame(tick);
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      finish();
    };
    const onClick = () => finish();

    window.addEventListener("keydown", onKey);
    const target = node.current;
    target?.addEventListener("click", onClick);

    let observer: IntersectionObserver | undefined;
    if (target && typeof IntersectionObserver === "function") {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) start();
      }, { threshold: 0.2 });
      observer.observe(target);
    } else {
      start();
    }

    const timeout = window.setTimeout(start, delay + 40);

    return () => {
      cancelAnimationFrame(frame.current);
      clearTimeout(timeout);
      observer?.disconnect();
      window.removeEventListener("keydown", onKey);
      target?.removeEventListener("click", onClick);
    };
  }, [text, length, speed, delay, reduced]);

  return {
    node,
    visible: typedSlice(text, count),
    complete: count >= length,
  };
}

function TypedRun({ text, speed = defaultTypedSpeed, delay = defaultTypedDelay, className }: TypedTextProps) {
  const { node, visible, complete } = useTypedText(text, speed, delay);
  return (
    <span ref={node} className={className ? `typed-text ${className}` : "typed-text"}>
      <span className="sr-only">{text}</span>
      <span className="typed-text-sizer" aria-hidden="true">{text}</span>
      <span className="typed-text-live" aria-hidden="true">
        {visible}
        {!complete && <span className="typed-caret" />}
      </span>
    </span>
  );
}

export function TypedText(props: TypedTextProps) {
  return <TypedRun key={props.text} {...props} />;
}

export function typedFollowDelay(text: string, speed = defaultTypedSpeed, delay = defaultTypedDelay) {
  return typedDuration(text, speed, delay) + 80;
}
