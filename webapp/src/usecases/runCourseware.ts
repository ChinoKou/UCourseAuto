import type { AppErrorDetail } from "@/error/report";
import { reportWarning } from "@/error/report";
import {
  sectionKeyOf,
  summarizeSectionFailures,
  type SectionFailureCause,
} from "@/logic/courseware/sectionOutcome";
import { buildSyncStudyRecordRequest, isReportablePage, type StudyPhase } from "@/logic/studyRecord/buildRequest";
import { createRunProgress } from "@/schema/domain/progress";
import type { ModelCourse, ModelTextbook } from "@/schema/domain/course";
import type { CoursewareSection } from "@/schema/domain/courseware";
import {
  describeFailure,
  errorFromFailure,
  type RunCoursewareInput,
  type RunPorts,
} from "@/usecases/ports";
import {
  buildFailedSectionRecord,
  emitRunActivity,
  reportFailedSection,
  sleepWithCooldown,
} from "@/usecases/runTelemetry";

/**
 * 刷课执行: 取当前用户姓名后逐课程逐教材逐章逐节处理。
 * 反刷课检测开启时, 每个教材先以零时长段上报, 触发平台检测后再上报真实时长。
 */

export type RunOutcome =
  | {
      status: "completed";
      courses: ModelCourse[];
      skippedSections: number;
      failedUploads: number;
    }
  | {
      status: "stopped";
      skippedSections: number;
      failedUploads: number;
    }
  | { status: "failed"; error: AppErrorDetail };

export type { SectionFailureCause };

interface RunCounter {
  stopped: boolean;
  failedSections: Map<string, SectionFailureCause>;
}

type UploadOutcome = "success" | "failed" | "stopped";

export async function runCourseware(
  ports: RunPorts,
  input: RunCoursewareInput,
): Promise<RunOutcome> {
  if (input.courses.length === 0) {
    return { status: "completed", courses: [], skippedSections: 0, failedUploads: 0 };
  }

  const userResult = await ports.fetchCurrentUser(input.site, input.token);
  if (!userResult.ok) {
    return { status: "failed", error: errorFromFailure("获取用户信息失败", userResult.failure) };
  }
  const userName = userResult.data.name;
  emitRunActivity(ports.observer, "info", `开始执行学习任务`, `操作账号：${userName}`);

  const progress = createRunProgress(input.courses.length);
  const report = (): void => {
    ports.observer.onRunProgress({ ...progress });
  };
  const counter: RunCounter = { stopped: false, failedSections: new Map() };
  const selectedSet = input.selectedPageIds;
  const isPageSelected = (pageId: number): boolean =>
    selectedSet === undefined || selectedSet.has(pageId);

  const checkStop = (): boolean => {
    if (!counter.stopped && ports.stop.requested()) {
      counter.stopped = true;
    }
    return counter.stopped;
  };

  const uploadSection = async (
    section: CoursewareSection,
    studyStartTime: number,
    phase: StudyPhase,
  ): Promise<UploadOutcome> => {
    for (let retry = 0; ; retry += 1) {
      const request = buildSyncStudyRecordRequest(
        section,
        studyStartTime,
        userName,
        input.studyTime,
        phase,
        { randint: ports.randint, uniform: ports.uniform, now: ports.now },
      );
      const synced = await ports.syncStudyRecord(input.site, input.token, request);
      if (synced.ok) {
        return "success";
      }
      if (checkStop()) {
        return "stopped";
      }
      if (retry >= 3) {
        return "failed";
      }
      await ports.sleep(1);
    }
  };

  const runTextbook = async (
    course: ModelCourse,
    textbook: ModelTextbook,
    phase: StudyPhase,
  ): Promise<void> => {
    for (const [chapterIndex, chapter] of textbook.chapters.entries()) {
      progress.chapterName = chapter.chapter_name;
      progress.chapterIndex = chapterIndex + 1;
      progress.chapterTotal = textbook.chapters.length;
      progress.sectionIndex = 0;

      for (const [sectionIndex, section] of chapter.sections.entries()) {
        const reportablePages = section.pages
          .filter((page) => isPageSelected(page.page_id))
          .filter(isReportablePage);
        if (reportablePages.length === 0) {
          continue;
        }
        if (checkStop()) {
          return;
        }

        progress.sectionName = section.section_name;
        progress.sectionIndex = sectionIndex + 1;
        progress.sectionTotal = chapter.sections.length;
        progress.pageName = "";
        progress.pageIndex = 0;
        progress.pageTotal = reportablePages.length;
        report();

        const sectionKey = sectionKeyOf(course.course_id, textbook.textbook_id, section.section_id);
        const initialized = await ports.initializeSectionRecord(
          input.site,
          input.token,
          section.section_id,
        );
        if (!initialized.ok || initialized.data === 0) {
          if (phase === "realDuration") {
            counter.failedSections.set(sectionKey, "initialize");
            reportFailedSection(
              ports.observer,
              buildFailedSectionRecord(sectionKey, course, textbook, chapter, section, reportablePages, "initialize"),
            );
          }
          continue;
        }

        if (phase === "realDuration") {
          for (const [pageIndex, page] of reportablePages.entries()) {
            if (checkStop()) {
              return;
            }
            progress.pageName = page.page_name;
            progress.pageIndex = pageIndex + 1;
            report();

            if (page.page_content_type !== 6) {
              continue;
            }
            const videoElements = page.elements.filter((element) => element.kind === "video");
            const videoResults = await Promise.all(
              videoElements.map(async (element) => ({
                videoId: element.video_id,
                result: await ports.reportVideoBehavior(
                  input.site,
                  input.token,
                  course.class_id,
                  textbook.textbook_id,
                  chapter.chapter_id,
                  element.video_id,
                ),
              })),
            );
            const failedVideoIds = videoResults
              .filter((item) => !item.result.ok)
              .map((item) => item.videoId);
            if (failedVideoIds.length > 0) {
              reportWarning(
                "视频观看行为没有记录",
                `${failedVideoIds.length} 个视频的观看行为上报失败: ${failedVideoIds.join("、")}。学习记录仍会照常上报。`,
              );
            }
            for (const element of videoElements) {
              void element;
              await ports.sleep(0.3);
            }
          }
        }

        const uploaded = await uploadSection(
          { ...section, pages: reportablePages },
          initialized.data,
          phase,
        );
        if (uploaded === "stopped") {
          return;
        }

        if (phase === "realDuration") {
          if (uploaded === "success") {
            for (const page of reportablePages) {
              page.is_complete = true;
            }
            counter.failedSections.delete(sectionKey);
            progress.completedSections += 1;
            ports.persist(input.courses);
            emitRunActivity(
              ports.observer,
              "success",
              `${section.section_name} 已完成`,
              `${reportablePages.length} 个页面上报成功 · ${chapter.chapter_name}`,
              section.section_id,
            );
            report();
          } else {
            counter.failedSections.set(sectionKey, "upload");
            reportFailedSection(
              ports.observer,
              buildFailedSectionRecord(sectionKey, course, textbook, chapter, section, reportablePages, "upload"),
            );
          }
          await sleepWithCooldown(ports.observer, ports.sleep, input.sectionCooldown);
        }
      }
    }
  };

  for (const [courseIndex, course] of input.courses.entries()) {
    progress.courseName = course.course_name;
    progress.courseIndex = courseIndex + 1;

    for (const [textbookIndex, textbook] of course.textbooks.entries()) {
      progress.textbookName = textbook.textbook_name;
      progress.textbookIndex = textbookIndex + 1;
      progress.textbookTotal = course.textbooks.length;
      progress.chapterIndex = 0;
      report();

      if (input.antiDetection) {
        ports.observer.onAntiDetectionStage("zeroDuration");
        emitRunActivity(ports.observer, "info", `进入零时长预报阶段`, textbook.textbook_name);
        await runTextbook(course, textbook, "zeroDuration");
        if (counter.stopped) {
          emitRunActivity(ports.observer, "info", "已安全停止任务");
          return { status: "stopped", ...summarizeSectionFailures(counter.failedSections) };
        }

        ports.observer.onAntiDetectionStage("trigger");
        emitRunActivity(ports.observer, "info", `触发平台检测`, textbook.textbook_name);
        const detection = await ports.triggerTextbookDetection(
          input.site,
          input.token,
          course.course_id,
          textbook.textbook_id,
        );
        if (!detection.ok) {
          reportWarning("平台检测没有通过", describeFailure(detection.failure));
          emitRunActivity(ports.observer, "warning", "平台检测未通过，继续执行时长同步");
        }
        ports.observer.onAntiDetectionStage("realDuration");
        emitRunActivity(ports.observer, "info", `进入完整时长写回阶段`, textbook.textbook_name);
      }

      await runTextbook(course, textbook, "realDuration");
      if (counter.stopped) {
        emitRunActivity(ports.observer, "info", "已安全停止任务");
        return { status: "stopped", ...summarizeSectionFailures(counter.failedSections) };
      }
    }
  }

  ports.persist(input.courses);
  emitRunActivity(ports.observer, "success", "本轮学习任务执行完毕");

  return {
    status: "completed",
    courses: input.courses,
    ...summarizeSectionFailures(counter.failedSections),
  };
}
