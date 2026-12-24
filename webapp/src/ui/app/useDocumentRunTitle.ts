import { useEffect } from "react";

import type { RunPhase } from "@/state/runStore";

/** 运行期间实时同步浏览器标签页标题，方便切走标签页时余光掌握进度 */
export const useDocumentRunTitle = (
  phase: RunPhase,
  percent: number,
  activeCourseName: string | null,
): void => {
  useEffect(() => {
    if (phase === "running") {
      document.title = `[${percent}%] 学习中 · UCourseAuto`;
      return;
    }
    if (phase === "stopping") {
      document.title = `[${percent}%] 正在停止 · UCourseAuto`;
      return;
    }
    document.title =
      activeCourseName !== null
        ? `${activeCourseName} · UCourseAuto`
        : "工作台 · UCourseAuto";
  }, [phase, percent, activeCourseName]);
};
