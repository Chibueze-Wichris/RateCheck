"use client";

import { useEffect, useState } from "react";

interface FolioState {
  num: string;
  title: string;
}

/**
 * Chaptered-editorial nav: a folio in the margin. Chapter number and title,
 * updating as chapters pass. No sequence counters, no progress bar.
 */
export function Folio() {
  const [current, setCurrent] = useState<FolioState | null>(null);

  useEffect(() => {
    const chapters = Array.from(document.querySelectorAll<HTMLElement>("[data-rc-chapter]"));
    if (!chapters.length) return;

    const pick = () => {
      const mid = window.innerHeight * 0.45;
      let found: FolioState | null = null;
      for (const el of chapters) {
        const r = el.getBoundingClientRect();
        if (r.top <= mid && r.bottom >= mid) {
          found = { num: el.dataset.num ?? "", title: el.dataset.title ?? "" };
        }
      }
      setCurrent(found);
    };

    const io = new IntersectionObserver(pick, {
      rootMargin: "-44% 0px -44% 0px",
      threshold: 0,
    });
    chapters.forEach((c) => io.observe(c));
    pick();
    return () => io.disconnect();
  }, []);

  if (!current) return null;

  return (
    <aside className="rc-folio" aria-hidden="true">
      <span className="rc-folio-num">{current.num}</span>
      <span className="rc-folio-title">{current.title}</span>
    </aside>
  );
}
