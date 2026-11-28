import type { ReactNode } from "react";
import { STAGE_LAYOUT } from "@/lib/stage/layout";
import type { Region } from "@/lib/stage/op";
import { FitRegion } from "./fit";

/* مواضع المناطق الثلاث. كل موضع يستقبل عقدة، والفارغ (null) لا يُرسم، فتتقاسم الباقية العرض.
   موضع `wideBoard` يسبق الشكل والسبورة. دون 80rem يملأ عرض المسرح، ومن 80rem يدخل معهما
   في العمود الرئيسي ويخضع لاحتواء الارتفاع معهما، وتبقى الملاحظات في عمودها المجاور. */

function StageSlot({ name, className, fitHeight, latestItemId, children }: {
  name: Region | "main";
  className: string;
  fitHeight: boolean;
  latestItemId?: string;
  children: ReactNode;
}) {
  return fitHeight ? (
    <FitRegion slot={name} className={className} latestItemId={latestItemId}>{children}</FitRegion>
  ) : (
    <div data-slot={name} className={className}>{children}</div>
  );
}

export function StageLayout({
  wideBoard,
  figure,
  board,
  notes,
  fitHeight = false,
  latestFigureItemId,
}: {
  wideBoard?: ReactNode;
  figure?: ReactNode;
  board?: ReactNode;
  notes?: ReactNode;
  fitHeight?: boolean;
  latestFigureItemId?: string;
}) {
  const fittedRoot = fitHeight ? "min-[80rem]:min-h-0 min-[80rem]:flex-1" : "";
  const notesSlot = notes ? (
    <StageSlot name="notes" className={STAGE_LAYOUT.notes} fitHeight={fitHeight}>
      {notes}
    </StageSlot>
  ) : null;

  if (wideBoard) {
    const allSlots = figure && board && notes;
    let columns = "";
    if (allSlots) columns = STAGE_LAYOUT.wideAllSlots;
    else if (figure && (board || notes)) columns = STAGE_LAYOUT.wideFigureAndText;
    else if (board && notes) columns = STAGE_LAYOUT.wideTextOnly;

    return (
      <div data-stage-layout className={`${STAGE_LAYOUT.wideRoot} ${columns} ${fittedRoot}`}>
        <StageSlot
          name="main"
          className={`${STAGE_LAYOUT.wideMain} ${fitHeight ? STAGE_LAYOUT.wideMainFit : ""}`}
          fitHeight={fitHeight}
        >
          <div data-slot="wide-board" className={STAGE_LAYOUT.wideBoard}>{wideBoard}</div>
          {figure || board ? (
            <div className={STAGE_LAYOUT.wideRow}>
              {figure ? (
                <div data-slot="figure" className={`${STAGE_LAYOUT.figure} ${allSlots ? STAGE_LAYOUT.wideFigureWithNotes : ""}`}>
                  {figure}
                </div>
              ) : null}
              {board ? <div data-slot="board" className={STAGE_LAYOUT.board}>{board}</div> : null}
            </div>
          ) : null}
        </StageSlot>
        {notesSlot}
      </div>
    );
  }

  const main = figure && board ? STAGE_LAYOUT.mainTogether : STAGE_LAYOUT.mainAlone;

  return (
    <div data-stage-layout className={`${STAGE_LAYOUT.root} ${fittedRoot}`}>
      {figure ? (
        <StageSlot
          name="figure"
          className={`${STAGE_LAYOUT.figure} ${main}`}
          fitHeight={fitHeight}
          latestItemId={latestFigureItemId}
        >
          {figure}
        </StageSlot>
      ) : null}
      {board || notes ? (
        <div data-slot="text" className={STAGE_LAYOUT.text}>
          {board ? (
            <StageSlot name="board" className={`${STAGE_LAYOUT.board} ${main}`} fitHeight={fitHeight}>
              {board}
            </StageSlot>
          ) : null}
          {notesSlot}
        </div>
      ) : null}
    </div>
  );
}
