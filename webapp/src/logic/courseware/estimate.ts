import { isReportablePage } from "@/logic/studyRecord/buildRequest";
import type { StudyTime } from "@/schema/domain/config";
import type { ModelCourse } from "@/schema/domain/course";
import type { CoursewarePage } from "@/schema/domain/courseware";

/** 与 syncStudyRecord 上报构造一致的单页时长上限(秒) */
const MAX_STUDY_TIME = 3600;

/** 与域模型一致的页面展示分类 */
export type PageCategory = "video" | "question" | "document" | "content" | "other";

/** 根据页面类型与元素内容判定分类: 与 buildSyncStudyRecordRequest 保持单一规则 */
export const classifyPage = (page: CoursewarePage): PageCategory => {
  if (page.page_content_type === 6) return "video";
  if (page.page_content_type === 7) return "question";
  if (page.page_content_type === 5) {
    return page.elements.some((el) => el.kind === "document")
      ? "document"
      : "content";
  }
  return "other";
};

/** 选中任务队列的页面构成与耗时估算 */
export interface QueueEstimate {
  courseCount: number;
  sectionCount: number;
  totalPages: number;
  incompletePages: number;
  completedPages: number;
  videoPages: number;
  questionPages: number;
  documentPages: number;
  otherPages: number;
  videoElementCount: number;
  /** 上报给平台的模拟学习时长下限(秒) */
  reportedMinSeconds: number;
  /** 上报给平台的模拟学习时长上限(秒) */
  reportedMaxSeconds: number;
  /** 实际浏览器预计执行秒数(含视频间隔、节间冷却与网络请求估算) */
  estimatedRunSeconds: number;
}

/** 计算已选页面集合的队列构成、上报时长区间与预计运行耗时 */
export const estimateRunQueue = (
  courses: ReadonlyArray<ModelCourse>,
  selectedPageIds: ReadonlySet<number>,
  studyTime: StudyTime,
  sectionCooldown: number,
  antiDetection: boolean,
): QueueEstimate => {
  let courseCount = 0;
  let sectionCount = 0;
  let totalPages = 0;
  let incompletePages = 0;
  let completedPages = 0;
  let videoPages = 0;
  let questionPages = 0;
  let documentPages = 0;
  let otherPages = 0;
  let videoElementCount = 0;
  let reportedMinSeconds = 0;
  let reportedMaxSeconds = 0;

  for (const course of courses) {
    let courseHasHit = false;
    for (const textbook of course.textbooks) {
      for (const chapter of textbook.chapters) {
        for (const section of chapter.sections) {
          const picked = section.pages.filter((page) =>
            selectedPageIds.has(page.page_id),
          );
          if (picked.length === 0) {
            continue;
          }
          const reportable = picked.filter(isReportablePage);
          if (reportable.length > 0) {
            courseHasHit = true;
            sectionCount += 1;
          }
          for (const page of picked) {
            totalPages += 1;
            if (page.is_complete) {
              completedPages += 1;
            } else {
              incompletePages += 1;
            }
            const category = classifyPage(page);
            const reportablePage = isReportablePage(page);
            if (category === "video") {
              videoPages += 1;
              if (reportablePage) {
                for (const el of page.elements) {
                  if (el.kind === "video") {
                    videoElementCount += 1;
                    reportedMinSeconds += el.video_length;
                    reportedMaxSeconds += el.video_length;
                  }
                }
              }
            } else if (category === "question") {
              questionPages += 1;
              if (reportablePage) {
                reportedMinSeconds += Math.min(studyTime.question.min, MAX_STUDY_TIME);
                reportedMaxSeconds += Math.min(studyTime.question.max, MAX_STUDY_TIME);
              }
            } else if (category === "document" || category === "content") {
              documentPages += 1;
              if (reportablePage) {
                const elementCount = page.elements.length;
                const range =
                  category === "document" ? studyTime.document : studyTime.content;
                reportedMinSeconds += Math.min(range.min * elementCount, MAX_STUDY_TIME);
                reportedMaxSeconds += Math.min(range.max * elementCount, MAX_STUDY_TIME);
              }
            } else {
              otherPages += 1;
            }
          }
        }
      }
    }
    if (courseHasHit) {
      courseCount += 1;
    }
  }

  // 每节初始化与上报网络开销按约 0.55 秒估算, 视频元素间隔 0.35 秒, 反刷课多一轮零时长同步
  const baseRun =
    sectionCount * (sectionCooldown + 0.55) + videoElementCount * 0.35;
  const antiExtra = antiDetection ? sectionCount * 0.45 + courseCount * 2 : 0;
  const estimatedRunSeconds =
    sectionCount === 0 ? 0 : Math.max(1, Math.round(baseRun + antiExtra));

  return {
    courseCount,
    sectionCount,
    totalPages,
    incompletePages,
    completedPages,
    videoPages,
    questionPages,
    documentPages,
    otherPages,
    videoElementCount,
    reportedMinSeconds,
    reportedMaxSeconds,
    estimatedRunSeconds,
  };
};

/** 格式化时长为人可读文本(例如 45 秒 / 3 分 20 秒 / 1 小时 12 分) */
export const formatDurationCompact = (totalSeconds: number): string => {
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe < 60) {
    return `${safe} 秒`;
  }
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return minutes > 0 ? `${hours} 小时 ${minutes} 分` : `${hours} 小时`;
  }
  return seconds > 0 ? `${minutes} 分 ${seconds} 秒` : `${minutes} 分钟`;
};

/** 紧凑格式化上报时长区间，跨单位时完整保留下界与上界 */
export const formatDurationRange = (minSeconds: number, maxSeconds: number): string => {
  const minSafe = Math.max(0, Math.round(minSeconds));
  const maxSafe = Math.max(minSafe, Math.round(maxSeconds));
  if (maxSafe === 0) {
    return "0 秒";
  }
  if (minSafe === maxSafe) {
    return formatDurationCompact(minSafe);
  }
  if (maxSafe >= 3600) {
    if (minSafe < 3600) {
      return `${formatDurationCompact(minSafe)} – ${formatDurationCompact(maxSafe)}`;
    }
    const a = (minSafe / 3600).toFixed(1).replace(/\.0$/, "");
    const b = (maxSafe / 3600).toFixed(1).replace(/\.0$/, "");
    return a === b ? `${a} 小时` : `${a} – ${b} 小时`;
  }
  if (maxSafe >= 60) {
    if (minSafe < 60) {
      return `${formatDurationCompact(minSafe)} – ${formatDurationCompact(maxSafe)}`;
    }
    const a = Math.round(minSafe / 60);
    const b = Math.round(maxSafe / 60);
    if (a === b) {
      return `${formatDurationCompact(minSafe)} – ${formatDurationCompact(maxSafe)}`;
    }
    return `${a} – ${b} 分钟`;
  }
  return `${minSafe} – ${maxSafe} 秒`;
};
