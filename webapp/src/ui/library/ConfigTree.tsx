import {
  IconCheck,
  IconLoader2,
  IconPlayerPause,
} from "@tabler/icons-react";
import { useMemo } from "react";
import { VList } from "virtua";

import type { AppErrorDetail } from "@/error/report";
import type { ModelCourse } from "@/schema/domain/course";
import type { ConfigProgress } from "@/schema/domain/progress";
import type { CourseTextbookGroup } from "@/usecases/configureCourseware";
import { causeLabelOf } from "@/ui/common/errorPresentation";
import { TreeRow, type TreeState } from "@/ui/common/Tree";
import { resolveDisplayedSyncCourses } from "@/ui/library/useCourseImport";

export interface ConfigTreeProps {
  groups: ReadonlyArray<CourseTextbookGroup>;
  progress: ConfigProgress | null;
  coursesSnapshot: ReadonlyArray<ModelCourse> | null;
  result: ReadonlyArray<ModelCourse> | null;
  error: AppErrorDetail | null;
  skippedChapterIds?: ReadonlySet<number>;
  skippedTextbookIds?: ReadonlySet<number>;
  expandedOverride?: ReadonlySet<string> | null;
  onUserExpandedChange?: (next: Set<string>) => void;
}

interface DisplayTreeItem {
  id: string;
  depth: number;
  tone: "course" | "textbook" | "chapter" | "section";
  title: string;
  meta?: string;
  state: TreeState;
  errorHint?: string;
  hasChildren: boolean;
}

/** 课件同步解析进度树: 自动跟踪同步链路，完成后自动展开至章节层，受阻时祖先静默暂停 */
export function ConfigTree({
  groups,
  progress,
  coursesSnapshot,
  result,
  error,
  skippedChapterIds = new Set<number>(),
  skippedTextbookIds = new Set<number>(),
  expandedOverride = null,
  onUserExpandedChange,
}: ConfigTreeProps) {
  const currentCourses = useMemo(
    () => resolveDisplayedSyncCourses(groups, coursesSnapshot, result),
    [groups, coursesSnapshot, result],
  );

  const autoExpandedNodes = useMemo((): Set<string> => {
    const next = new Set<string>();
    if (error !== null) {
      if (error.targetKey !== undefined) next.add(error.targetKey);
      if (progress?.courseId !== undefined) next.add(`c-${progress.courseId}`);
      if (progress?.courseId !== undefined && progress?.textbookId !== undefined) {
        next.add(`t-${progress.courseId}-${progress.textbookId}`);
      }
      return next;
    }
    if (result !== null) {
      for (const course of result) {
        next.add(`c-${course.course_id}`);
        for (const tb of course.textbooks) {
          next.add(`t-${course.course_id}-${tb.textbook_id}`);
        }
      }
      return next;
    }
    if (progress !== null) {
      if (progress.courseId !== undefined) next.add(`c-${progress.courseId}`);
      if (progress.courseId !== undefined && progress.textbookId !== undefined) {
        next.add(`t-${progress.courseId}-${progress.textbookId}`);
      }
      if (progress.chapterId !== undefined) next.add(`ch-${progress.chapterId}`);
    }
    return next;
  }, [error, result, progress]);

  const expandedNodes = useMemo((): Set<string> => {
    if (expandedOverride !== null) {
      if (
        result === null &&
        error === null &&
        progress !== null &&
        progress.chapterId !== undefined
      ) {
        const next = new Set(expandedOverride);
        for (const id of next) {
          if (id.startsWith("ch-") && id !== `ch-${progress.chapterId}`) {
            next.delete(id);
          }
        }
        next.add(`ch-${progress.chapterId}`);
        if (progress.courseId !== undefined) next.add(`c-${progress.courseId}`);
        if (progress.textbookId !== undefined) {
          next.add(`t-${progress.courseId}-${progress.textbookId}`);
        }
        return next;
      }
      return new Set(expandedOverride);
    }
    return autoExpandedNodes;
  }, [expandedOverride, autoExpandedNodes, result, error, progress]);

  const toggleExpand = (nodeId: string): void => {
    const next = new Set(expandedNodes);
    if (next.has(nodeId)) {
      next.delete(nodeId);
    } else {
      next.add(nodeId);
    }
    onUserExpandedChange?.(next);
  };

  const pausedOnError = error !== null;
  const conciseErrorHint =
    error === null ? undefined : causeLabelOf(error.cause) ?? error.title;

  const visibleItems = useMemo((): DisplayTreeItem[] => {
    const items: DisplayTreeItem[] = [];

    for (const [courseIdx, course] of currentCourses.entries()) {
      const courseKey = `c-${course.course_id}`;
      const isCourseExpanded = expandedNodes.has(courseKey);
      let courseState: TreeState = "pending";
      let courseErrorHint: string | undefined;

      if (
        error !== null &&
        (error.targetKey === courseKey ||
          (progress?.courseId === course.course_id && error.targetKind === undefined))
      ) {
        courseState = "error";
        courseErrorHint = conciseErrorHint;
      } else if (result !== null) {
        courseState = "done";
      } else if (progress !== null) {
        if (progress.courseIndex > courseIdx + 1) {
          courseState = "done";
        } else if (progress.courseIndex === courseIdx + 1) {
          courseState = pausedOnError ? "paused" : "active";
        }
      }

      items.push({
        id: courseKey,
        depth: 0,
        tone: "course",
        title: course.course_name,
        meta: `${course.textbooks.length} 本教材`,
        state: courseState,
        errorHint: courseErrorHint,
        hasChildren: course.textbooks.length > 0,
      });
      if (!isCourseExpanded) continue;

      for (const [tbIdx, tb] of course.textbooks.entries()) {
        const tbKey = `t-${course.course_id}-${tb.textbook_id}`;
        const isTbExpanded = expandedNodes.has(tbKey);
        const isSkipped = skippedTextbookIds.has(tb.textbook_id);
        let tbState: TreeState = "pending";
        let tbErrorHint: string | undefined;

        if (isSkipped) {
          tbState = "skipped";
        } else if (
          error !== null &&
          (error.targetKey === tbKey ||
            (error.targetKind === "textbook" && error.targetId === tb.textbook_id))
        ) {
          tbState = "error";
          tbErrorHint = conciseErrorHint;
        } else if (result !== null) {
          tbState = "done";
        } else if (progress !== null && progress.courseIndex === courseIdx + 1) {
          if (progress.textbookIndex > tbIdx + 1) {
            tbState = "done";
          } else if (progress.textbookIndex === tbIdx + 1) {
            tbState = pausedOnError ? "paused" : "active";
          }
        } else if (progress !== null && progress.courseIndex > courseIdx + 1) {
          tbState = "done";
        }

        items.push({
          id: tbKey,
          depth: 1,
          tone: "textbook",
          title: tb.textbook_name,
          meta: isSkipped
            ? "已跳过"
            : tb.chapters.length > 0
              ? `${tb.chapters.length} 章`
              : tbState === "active"
                ? "读取目录中…"
                : tbState === "paused"
                  ? "受阻暂停"
                  : "待同步",
          state: tbState,
          errorHint: tbErrorHint,
          hasChildren: tb.chapters.length > 0,
        });
        if (!isTbExpanded) continue;

        for (const [chIdx, ch] of tb.chapters.entries()) {
          const chKey = `ch-${ch.chapter_id}`;
          const isChSkipped = skippedChapterIds.has(ch.chapter_id);
          let chState: TreeState = "pending";
          let chErrorHint: string | undefined;

          if (isChSkipped) {
            chState = "skipped";
          } else if (
            error !== null &&
            (error.targetKey === chKey ||
              (error.targetKind === "chapter" && error.targetId === ch.chapter_id))
          ) {
            chState = "error";
            chErrorHint = conciseErrorHint;
          } else if (result !== null) {
            chState = "done";
          } else if (
            progress !== null &&
            progress.courseIndex === courseIdx + 1 &&
            progress.textbookIndex === tbIdx + 1
          ) {
            if (progress.chapterIndex > chIdx + 1) {
              chState = "done";
            } else if (progress.chapterIndex === chIdx + 1) {
              chState = pausedOnError ? "paused" : "active";
            }
          } else if (
            progress !== null &&
            (progress.courseIndex > courseIdx + 1 ||
              (progress.courseIndex === courseIdx + 1 && progress.textbookIndex > tbIdx + 1))
          ) {
            chState = "done";
          }

          const pageCount = ch.sections.reduce((sum, s) => sum + s.pages.length, 0);
          const isChExpanded = expandedNodes.has(chKey);

          items.push({
            id: chKey,
            depth: 2,
            tone: "chapter",
            title: ch.chapter_name,
            meta: isChSkipped
              ? "已跳过"
              : pageCount > 0
                ? `${ch.sections.length} 节 · ${pageCount} 页`
                : chState === "active"
                  ? "解析内容与记录…"
                  : chState === "error"
                    ? "同步受阻"
                    : "待同步",
            state: chState,
            errorHint: chErrorHint,
            hasChildren: ch.sections.length > 0,
          });

          if (isChExpanded && ch.sections.length > 0) {
            for (const [secIdx, sec] of ch.sections.entries()) {
              let secState: TreeState = "pending";
              if (chState === "done") secState = "done";
              else if (chState === "skipped") secState = "skipped";
              else if (progress !== null && progress.chapterId === ch.chapter_id) {
                if (progress.sectionId === sec.section_id) {
                  secState = pausedOnError ? "paused" : "active";
                } else if (
                  progress.sectionIndex !== undefined &&
                  secIdx + 1 < progress.sectionIndex
                ) {
                  secState = "done";
                }
              }

              items.push({
                id: `s-${sec.section_id}`,
                depth: 3,
                tone: "section",
                title: sec.section_name,
                meta: `${sec.pages.length} 页`,
                state: secState,
                hasChildren: false,
              });
            }
          }
        }
      }
    }
    return items;
  }, [
    currentCourses,
    expandedNodes,
    error,
    conciseErrorHint,
    pausedOnError,
    result,
    progress,
    skippedChapterIds,
    skippedTextbookIds,
  ]);

  return (
    <div className="uc-config-tree-list uc-tree" role="tree" aria-label="课件同步进度树">
      <VList data={visibleItems} className="uc-config-tree-list__vlist">
        {(item) => {
          const isExpanded = expandedNodes.has(item.id);
          let trailing = null;
          if (item.state === "error") {
            trailing = <span className="uc-badge uc-badge--danger">受阻</span>;
          } else if (item.state === "paused") {
            trailing = (
              <span className="uc-tree-row-paused-tag">
                <IconPlayerPause size={11} />
                <span>已暂停</span>
              </span>
            );
          } else if (item.state === "skipped") {
            trailing = <span className="uc-badge uc-badge--muted">已跳过</span>;
          } else if (item.state === "active") {
            trailing = (
              <span className="uc-tree-row-active-tag">
                <IconLoader2 size={12} className="uc-spin" />
                <span>同步中</span>
              </span>
            );
          } else if (item.state === "done") {
            trailing = (
              <span className="uc-tree-row-done-tag">
                <IconCheck size={13} stroke={2.6} />
              </span>
            );
          }

          return (
            <TreeRow
              key={item.id}
              depth={item.depth}
              tone={item.tone}
              title={item.title}
              meta={item.meta}
              state={item.state}
              errorHint={item.errorHint}
              expanded={isExpanded}
              onToggle={
                item.hasChildren
                  ? () => {
                      toggleExpand(item.id);
                    }
                  : undefined
              }
              trailing={trailing}
            />
          );
        }}
      </VList>
    </div>
  );
}
