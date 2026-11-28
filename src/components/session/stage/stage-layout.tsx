import type { ReactNode } from "react";
import { STAGE_LAYOUT } from "@/lib/stage/layout";
import type { Region } from "@/lib/stage/op";
import { FitRegion } from "./fit";

function StageSlot({ name, className, fitHeight, latestItemId, children }: {
  name: Region;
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
  figure,
  board,
  notes,
  fitHeight = false,
  latestFigureItemId,
}: {
  figure?: ReactNode;
  board?: ReactNode;
  notes?: ReactNode;
  fitHeight?: boolean;
  latestFigureItemId?: string;
}) {
  const main = figure && board ? STAGE_LAYOUT.mainTogether : STAGE_LAYOUT.mainAlone;

  return (
    <div data-stage-layout className={`${STAGE_LAYOUT.root} ${fitHeight ? "min-[80rem]:min-h-0 min-[80rem]:flex-1" : ""}`}>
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
          {notes ? (
            <StageSlot name="notes" className={STAGE_LAYOUT.notes} fitHeight={fitHeight}>
              {notes}
            </StageSlot>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
