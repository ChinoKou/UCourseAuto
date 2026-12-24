import { create } from "zustand";

import type { AppErrorDetail } from "@/error/report";
import type {
  AntiDetectionStage,
  CooldownState,
  FailedSectionRecord,
  RunActivityEvent,
  RunProgress,
} from "@/schema/domain/progress";

/**
 * 刷课运行状态机与实时进度: 阶段流转由业务动作驱动,
 * 界面只订阅展示; 停止标志由 requestStop 触发, 检查点在业务动作内。
 */

/** 运行阶段 */
export type RunPhase = "idle" | "running" | "stopping" | "finished" | "error";

/** 本轮运行结果摘要 */
export interface RunResultSummary {
  skippedSections: number;
  failedUploads: number;
}

/** 进度初始值 */
const INITIAL_PROGRESS: RunProgress = {
  courseName: "",
  textbookName: "",
  chapterName: "",
  sectionName: "",
  pageName: "",
  courseIndex: 0,
  courseTotal: 0,
  textbookIndex: 0,
  textbookTotal: 0,
  chapterIndex: 0,
  chapterTotal: 0,
  sectionIndex: 0,
  sectionTotal: 0,
  pageIndex: 0,
  pageTotal: 0,
  completedSections: 0,
};

const MAX_ACTIVITY_EVENTS = 120;

/** 运行 store 状态 */
export interface RunStoreState {
  phase: RunPhase;
  progress: RunProgress;
  stopRequested: boolean;
  antiDetectionStage: AntiDetectionStage | null;
  backgrounded: boolean;
  errorMessage: string | null;
  errorDetail: AppErrorDetail | null;
  runSummary: RunResultSummary | null;
  selectedPageIds: ReadonlySet<number>;
  targetPageIds: ReadonlySet<number>;
  /** 本轮运行开始时间戳(毫秒) */
  startedAt: number | null;
  /** 本轮运行结束时间戳(毫秒) */
  endedAt: number | null;
  /** 实时活动事件时间线(最新在最前) */
  activityLog: ReadonlyArray<RunActivityEvent>;
  /** 当前节间冷却状态 */
  cooldown: CooldownState | null;
  /** 本轮失败或跳过的小节清单 */
  failedSections: ReadonlyArray<FailedSectionRecord>;
  /** 最近刚完成的小节 ID, 用于树行反馈 */
  lastCompletedSectionId: number | null;
  startRun: (targetIds?: ReadonlySet<number>) => void;
  requestStop: () => void;
  finishRun: (summary?: RunResultSummary) => void;
  failRun: (error: AppErrorDetail) => void;
  resetRun: () => void;
  resetForAccountChange: () => void;
  updateProgress: (progress: RunProgress) => void;
  setAntiDetectionStage: (stage: AntiDetectionStage | null) => void;
  setBackgrounded: (backgrounded: boolean) => void;
  pushActivity: (event: RunActivityEvent) => void;
  setCooldown: (cooldown: CooldownState | null) => void;
  addFailedSection: (record: FailedSectionRecord) => void;
  setSelectedPageIds: (ids: ReadonlySet<number>) => void;
  togglePageIds: (ids: ReadonlyArray<number>, checked: boolean) => void;
  selectAllPages: (allIds: ReadonlyArray<number>) => void;
  clearSelectedPages: () => void;
  forgetPageIds: (pageIds: ReadonlyArray<number>) => void;
}

export const useRunStore = create<RunStoreState>()((set) => ({
  phase: "idle",
  progress: INITIAL_PROGRESS,
  stopRequested: false,
  antiDetectionStage: null,
  backgrounded: false,
  errorMessage: null,
  errorDetail: null,
  runSummary: null,
  selectedPageIds: new Set<number>(),
  targetPageIds: new Set<number>(),
  startedAt: null,
  endedAt: null,
  activityLog: [],
  cooldown: null,
  failedSections: [],
  lastCompletedSectionId: null,
  startRun: (targetIds) => {
    set((state) => ({
      phase: "running",
      progress: INITIAL_PROGRESS,
      stopRequested: false,
      antiDetectionStage: null,
      backgrounded: false,
      errorMessage: null,
      errorDetail: null,
      runSummary: null,
      targetPageIds: new Set(targetIds ?? state.selectedPageIds),
      startedAt: Date.now(),
      endedAt: null,
      activityLog: [],
      cooldown: null,
      failedSections: [],
      lastCompletedSectionId: null,
    }));
  },
  requestStop: () => {
    set((state) => {
      if (state.phase === "running") {
        return { stopRequested: true, phase: "stopping" };
      }
      if (state.phase === "stopping") {
        return { stopRequested: true };
      }
      return {};
    });
  },
  finishRun: (summary) => {
    set({
      phase: "finished",
      runSummary: summary ?? null,
      cooldown: null,
      endedAt: Date.now(),
    });
  },
  failRun: (error) => {
    set({
      phase: "error",
      errorMessage: error.message,
      errorDetail: error,
      cooldown: null,
      endedAt: Date.now(),
    });
  },
  resetRun: () => {
    set({
      phase: "idle",
      progress: INITIAL_PROGRESS,
      stopRequested: false,
      antiDetectionStage: null,
      backgrounded: false,
      errorMessage: null,
      errorDetail: null,
      runSummary: null,
      targetPageIds: new Set(),
      startedAt: null,
      endedAt: null,
      activityLog: [],
      cooldown: null,
      failedSections: [],
      lastCompletedSectionId: null,
    });
  },
  resetForAccountChange: () => {
    set({
      phase: "idle",
      progress: INITIAL_PROGRESS,
      stopRequested: false,
      antiDetectionStage: null,
      backgrounded: false,
      errorMessage: null,
      errorDetail: null,
      runSummary: null,
      selectedPageIds: new Set<number>(),
      targetPageIds: new Set<number>(),
      startedAt: null,
      endedAt: null,
      activityLog: [],
      cooldown: null,
      failedSections: [],
      lastCompletedSectionId: null,
    });
  },
  updateProgress: (progress) => {
    set({ progress });
  },
  setAntiDetectionStage: (stage) => {
    set({ antiDetectionStage: stage });
  },
  setBackgrounded: (backgrounded) => {
    set({ backgrounded });
  },
  pushActivity: (event) => {
    set((state) => ({
      activityLog: [event, ...state.activityLog].slice(0, MAX_ACTIVITY_EVENTS),
      lastCompletedSectionId:
        event.level === "success" && event.sectionId !== undefined
          ? event.sectionId
          : state.lastCompletedSectionId,
    }));
  },
  setCooldown: (cooldown) => {
    set({ cooldown });
  },
  addFailedSection: (record) => {
    set((state) => {
      const filtered = state.failedSections.filter(
        (item) => item.sectionKey !== record.sectionKey,
      );
      return { failedSections: [...filtered, record] };
    });
  },
  setSelectedPageIds: (ids) => {
    set({ selectedPageIds: new Set(ids) });
  },
  togglePageIds: (ids, checked) => {
    set((state) => {
      const next = new Set(state.selectedPageIds);
      for (const id of ids) {
        if (checked) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }
      return { selectedPageIds: next };
    });
  },
  selectAllPages: (allIds) => {
    set({ selectedPageIds: new Set(allIds) });
  },
  clearSelectedPages: () => {
    set({ selectedPageIds: new Set() });
  },
  forgetPageIds: (pageIds) => {
    const removed = new Set(pageIds);
    set((state) => ({
      selectedPageIds: new Set(
        [...state.selectedPageIds].filter((id) => !removed.has(id)),
      ),
      targetPageIds: new Set([...state.targetPageIds].filter((id) => !removed.has(id))),
    }));
  },
}));
