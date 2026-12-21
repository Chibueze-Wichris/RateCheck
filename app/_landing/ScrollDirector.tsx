"use client";

import { useEffect } from "react";

/**
 * Hand-rolled scroll mechanism for the landing page (the engine is absent;
 * bespoke page JS is explicitly allowed). Writes --sc-p (0..1) onto every
 * [data-rc-scene] and adds .is-in to [data-rc-in] reveals, once.
 * Reduced motion: everything resolves to its final frame, no pin space.
 */
export function ScrollDirector() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scenes = Array.from(document.querySelectorAll<HTMLElement>("[data-rc-scene]"));
    const reveals = Array.from(document.querySelectorAll<HTMLElement>("[data-rc-in]"));

    if (reduced) {
      scenes.forEach((s) => s.style.setProperty("--sc-p", "1"));
      reveals.forEach((r) => r.classList.add("is-in"));
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }
      },
      { threshold: 0.2, rootMargin: "0px 0px -6% 0px" }
    );
    reveals.forEach((r) => io.observe(r));

    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      for (const el of scenes) {
        const r = el.getBoundingClientRect();
        let p: number;
        if (el.hasAttribute("data-rc-pin")) {
          const span = r.height - vh;
          p = span > 0 ? -r.top / span : 0;
        } else {
          p = (vh - r.top) / (vh + r.height);
        }
        el.style.setProperty("--sc-p", Math.min(1, Math.max(0, p)).toFixed(4));
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return null;
}
