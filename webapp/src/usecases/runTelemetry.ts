import type { ModelCourse, ModelTextbook } from "@/schema/domain/course";
import type { CoursewareChapter, CoursewarePage, CoursewareSection } from "@/schema/domain/courseware";
import type {
  FailedSectionRecord,
  RunActivityLevel,
} from "@/schema/domain/progress";
import type { RunObserver } from "@/usecases/ports";

let seq = 0;

/** 向运行观察者派发结构化活动事件 */
export const emitRunActivity = (
  observer: RunObserver,
  level: RunActivityLevel,
  title: string,
  detail?: string,
  sectionId?: number,
): void => {
  seq += 1;
  observer.onActivity?.({
    id: `act-${Date.now()}-${seq}`,
    timestamp: Date.now(),
    level,
    title,
    detail,
    sectionId,
  });
};

/** 通知当前节间冷却状态并在等待结束后清除 */
export const sleepWithCooldown = async (
  observer: RunObserver,
  sleep: (seconds: number) => Promise<void>,
  seconds: number,
): Promise<void> => {
  if (seconds > 0) {
    observer.onCooldown?.({ totalSeconds: seconds, startedAtMs: Date.now() });
  }
  try {
    await sleep(seconds);
  } finally {
    if (seconds > 0) {
      observer.onCooldown?.(null);
    }
  }
};

/** 构造小节失败记录 */
export const buildFailedSectionRecord = (
  sectionKey: string,
  course: ModelCourse,
  textbook: ModelTextbook,
  chapter: CoursewareChapter,
  section: CoursewareSection,
  pages: ReadonlyArray<CoursewarePage>,
  cause: FailedSectionRecord["cause"],
): FailedSectionRecord => ({
  sectionKey,
  sectionId: section.section_id,
  sectionName: section.section_name,
  chapterName: chapter.chapter_name,
  textbookName: textbook.textbook_name,
  courseName: course.course_name,
  pageIds: pages.map((page) => page.page_id),
  cause,
});

/** 向运行观察者记录失败或跳过的小节并同步写入活动日志 */
export const reportFailedSection = (
  observer: RunObserver,
  record: FailedSectionRecord,
): void => {
  observer.onSectionFailed?.(record);
  const label = record.cause === "initialize" ? "初始化受阻已跳过" : "上报失败已跳过";
  emitRunActivity(
    observer,
    "warning",
    `${record.sectionName} · ${label}`,
    `${record.courseName} › ${record.chapterName}`,
    record.sectionId,
  );
};
