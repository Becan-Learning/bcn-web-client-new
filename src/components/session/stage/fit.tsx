"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { planFit, planRegionFit } from "@/lib/stage/fit";
import { WIDE_STAGE_QUERY } from "@/lib/stage/layout";

/* يحتوي عنصرًا لا يلتفّ (معادلة، اشتقاق) في عرض منطقته: يقيس عرضه الطبيعي بخطّ كامل،
   فيصغّره حتى حدّ أدنى (`planFit`) ثم يسمح له بالالتفاف (`data-wrap`، وقواعده في globals.css).
   يضبط `--fit` و`data-wrap` على العنصر مباشرة لا عبر state، فلا إعادة رسم ولا وميض. */

export function Fit({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const target = ref.current;
    if (!target) return;
    const fit = () => {
      target.removeAttribute("data-wrap");
      target.style.setProperty("--fit", "1");
      const plan = planFit(target.scrollWidth, target.clientWidth);
      target.style.setProperty("--fit", String(plan.scale));
      if (plan.wrap) target.setAttribute("data-wrap", "true");
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-fit
      className={`group min-w-0 max-w-full overflow-x-auto overflow-y-hidden ${className}`}
    >
      <div className="[font-size:calc(var(--fit,1)*1em)]">{children}</div>
    </div>
  );
}

/** Figures can add a new mark to an earlier panel. Text regions grow at the end. */
function revealLatest(viewport: HTMLElement, content: HTMLElement, latestItemId?: string) {
  const latest = latestItemId && content.querySelector(`[data-element-id="${CSS.escape(latestItemId)}"]`);
  if (!latest) {
    viewport.scrollTop = viewport.scrollHeight;
    return;
  }

  const item = latest.getBoundingClientRect();
  const slot = viewport.getBoundingClientRect();
  if (item.bottom > slot.bottom || item.height > slot.height) {
    viewport.scrollTop += item.bottom - slot.bottom;
  } else if (item.top < slot.top) {
    viewport.scrollTop += item.top - slot.top;
  }
}

/** Fits a region in a height-constrained Stage without changing its text wrapping. */
export function FitRegion({ slot, className, latestItemId, children }: {
  slot: string;
  className: string;
  latestItemId?: string;
  children: ReactNode;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) return;
    const wide = window.matchMedia(WIDE_STAGE_QUERY);

    const fit = () => {
      if (!wide.matches) {
        viewport.removeAttribute("tabindex");
        return;
      }

      const naturalHeight = content.offsetHeight;
      const { scale, scroll } = planRegionFit(naturalHeight, viewport.clientHeight);
      viewport.style.setProperty("--stage-region-scale", String(scale));
      // Transforms retain the original layout size. Clip to the scaled block size
      // so the scrollport contains only the height the content actually occupies.
      viewport.style.setProperty("--stage-region-height", scale === 1 ? "auto" : `${Math.ceil(naturalHeight * scale)}px`);
      if (scroll) {
        viewport.tabIndex = 0;
        revealLatest(viewport, content, latestItemId);
      } else {
        viewport.removeAttribute("tabindex");
      }
    };

    fit();
    wide.addEventListener("change", fit);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(viewport);
    observer?.observe(content);
    return () => {
      wide.removeEventListener("change", fit);
      observer?.disconnect();
    };
  }, [latestItemId]);

  return (
    <div
      ref={viewportRef}
      data-slot={slot}
      className={`${className} min-[80rem]:overflow-auto min-[80rem]:overscroll-contain min-[80rem]:[scrollbar-gutter:stable] focus-visible:-outline-offset-2`}
    >
      <div className="min-[80rem]:overflow-clip min-[80rem]:[block-size:var(--stage-region-height,auto)]">
        <div ref={contentRef} className="min-[80rem]:origin-top min-[80rem]:[transform:scale(var(--stage-region-scale,1))]">
          {children}
        </div>
      </div>
    </div>
  );
}
