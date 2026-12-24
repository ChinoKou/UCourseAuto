import {
  IconAlertTriangle,
  IconCheck,
  IconChevronDown,
  IconCircleCheck,
  IconCircleDashed,
  IconFileText,
  IconFilter,
  IconHelpCircle,
  IconListDetails,
  IconRefresh,
  IconSearch,
  IconTrash,
  IconVideo,
  IconX,
} from "@tabler/icons-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { VList, type VListHandle } from "virtua";

import { classifyPage } from "@/logic/courseware/estimate";
import { summarizeCourseware } from "@/logic/courseware/statistics";
import {
  cloneCourses,
  collectPageIds,
  countPagesForTarget,
  pageIdsForTarget,
  type CoursewareTarget,
} from "@/logic/courseware/tree";
import type { ModelCourse, ModelTextbook } from "@/schema/domain/course";
import type {
  CoursewareChapter,
  CoursewarePage,
  CoursewareSection,
} from "@/schema/domain/courseware";
import { useConfigStore } from "@/state/configStore";
import { useRunStore } from "@/state/runStore";
import { AnimatedNumber } from "@/ui/common/AnimatedNumber";
import { Button } from "@/ui/common/Button";
import { ConfirmDialog } from "@/ui/common/Dialog";
import { TreeRow, type TreeState } from "@/ui/common/Tree";
import { TriStateCheck } from "@/ui/common/TriStateCheck";
import { useToast } from "@/ui/common/toast";

type StatusFilter = "all" | "incomplete" | "complete";
type ContentTypeFilter = "all" | "video" | "question" | "document";

type WorkspaceTreeRow =
  | {
      kind: "course";
      key: string;
      depth: number;
      course: ModelCourse;
      pageIds: number[];
      totalPages: number;
      completedPages: number;
      selectedCount: number;
      expanded: boolean;
      state: TreeState;
    }
  | {
      kind: "textbook";
      key: string;
      depth: number;
      course: ModelCourse;
      textbook: ModelTextbook;
      pageIds: number[];
      totalPages: number;
      completedPages: number;
      selectedCount: number;
      expanded: boolean;
      state: TreeState;
    }
  | {
      kind: "chapter";
      key: string;
      depth: number;
      course: ModelCourse;
      textbook: ModelTextbook;
      chapter: CoursewareChapter;
      pageIds: number[];
      totalPages: number;
      completedPages: number;
      selectedCount: number;
      expanded: boolean;
      state: TreeState;
    }
  | {
      kind: "section";
      key: string;
      depth: number;
      course: ModelCourse;
      textbook: ModelTextbook;
      chapter: CoursewareChapter;
      section: CoursewareSection;
      pageIds: number[];
      totalPages: number;
      completedPages: number;
      selectedCount: number;
      expanded: boolean;
      state: TreeState;
    }
  | {
      kind: "page";
      key: string;
      depth: number;
      course: ModelCourse;
      textbook: ModelTextbook;
      chapter: CoursewareChapter;
      section: CoursewareSection;
      page: CoursewarePage;
      pageIds: number[];
      totalPages: number;
      completedPages: number;
      selectedCount: number;
      state: TreeState;
    };

export interface CoursewarePaneProps {
  courses: ReadonlyArray<ModelCourse>;
  activeCourseId: number | null;
  runBusy: boolean;
  pruning: boolean;
  onRequestPrune: () => void;
}

const pageStatsOf = (pages: ReadonlyArray<CoursewarePage>) => ({
  total: pages.length,
  completed: pages.filter((p) => p.is_complete).length,
});

const sectionPageIds = (s: CoursewareSection): number[] =>
  s.pages.map((p) => p.page_id);
const chapterPageIds = (c: CoursewareChapter): number[] =>
  c.sections.flatMap(sectionPageIds);
const textbookPageIds = (t: ModelTextbook): number[] =>
  t.chapters.flatMap(chapterPageIds);
const coursePageIds = (c: ModelCourse): number[] =>
  c.textbooks.flatMap(textbookPageIds);

const matchesType = (page: CoursewarePage, filter: ContentTypeFilter): boolean => {
  if (filter === "all") return true;
  const kind = classifyPage(page);
  if (filter === "video") return kind === "video";
  if (filter === "question") return kind === "question";
  return kind === "document" || kind === "content";
};

const pageTypeMeta = (page: CoursewarePage) => {
  const kind = classifyPage(page);
  if (kind === "video") return { label: "视频", icon: IconVideo };
  if (kind === "question") return { label: "题目", icon: IconHelpCircle };
  if (kind === "document") return { label: "文档", icon: IconFileText };
  if (kind === "content") return { label: "文本", icon: IconListDetails };
  return { label: "单元", icon: IconFileText };
};

const filterCourses = (
  courses: ReadonlyArray<ModelCourse>,
  activeCourseId: number | null,
  query: string,
  statusFilter: StatusFilter,
  typeFilter: ContentTypeFilter,
): ModelCourse[] => {
  const kw = query.trim().toLowerCase();
  const base =
    activeCourseId === null
      ? courses
      : courses.filter((c) => c.course_id === activeCourseId);

  if (kw === "" && statusFilter === "all" && typeFilter === "all") {
    return [...base];
  }

  const out: ModelCourse[] = [];
  for (const course of base) {
    const cHit = kw !== "" && course.course_name.toLowerCase().includes(kw);
    const textbooks: ModelTextbook[] = [];
    for (const tb of course.textbooks) {
      const tbHit = cHit || (kw !== "" && tb.textbook_name.toLowerCase().includes(kw));
      const chapters: CoursewareChapter[] = [];
      for (const ch of tb.chapters) {
        const chHit = tbHit || (kw !== "" && ch.chapter_name.toLowerCase().includes(kw));
        const sections: CoursewareSection[] = [];
        for (const sec of ch.sections) {
          const sHit = chHit || (kw !== "" && sec.section_name.toLowerCase().includes(kw));
          const pages = sec.pages.filter((page) => {
            if (statusFilter === "incomplete" && page.is_complete) return false;
            if (statusFilter === "complete" && !page.is_complete) return false;
            if (!matchesType(page, typeFilter)) return false;
            return kw === "" || sHit || page.page_name.toLowerCase().includes(kw);
          });
          if (pages.length > 0) {
            sections.push({ ...sec, pages });
          }
        }
        if (sections.length > 0) {
          chapters.push({ ...ch, sections });
        }
      }
      if (chapters.length > 0) {
        textbooks.push({ ...tb, chapters });
      }
    }
    if (textbooks.length > 0) {
      out.push({ ...course, textbooks });
    }
  }
  return out;
};

/** 统一课件工作区: 搜索筛选、四/五层高可读树、唯一复选语义、上下文操作条与可撤销移除 */
export function CoursewarePane({
  courses,
  activeCourseId,
  runBusy,
  pruning,
  onRequestPrune,
}: CoursewarePaneProps) {
  const activeAccountKey = useConfigStore((state) => state.config.active_user);
  const removeCourseware = useConfigStore((state) => state.removeCourseware);
  const removePages = useConfigStore((state) => state.removePages);
  const restoreCoursewareSnapshot = useConfigStore(
    (state) => state.restoreCoursewareSnapshot,
  );
  const busy = runBusy || pruning;

  const progress = useRunStore((state) => state.progress);
  const selectedPageIds = useRunStore((state) => state.selectedPageIds);
  const lastCompletedSectionId = useRunStore((state) => state.lastCompletedSectionId);
  const togglePageIds = useRunStore((state) => state.togglePageIds);
  const selectAllPages = useRunStore((state) => state.selectAllPages);
  const clearSelectedPages = useRunStore((state) => state.clearSelectedPages);
  const forgetPageIds = useRunStore((state) => state.forgetPageIds);
  const toast = useToast();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [typeFilter, setTypeFilter] = useState<ContentTypeFilter>("all");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [expandedOverride, setExpandedOverride] = useState<{
    scope: string;
    nodes: Set<string>;
  } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    target: CoursewareTarget;
    displayName: string;
    title: string;
    message: string;
  } | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const listRef = useRef<VListHandle>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileSearchRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  const singleCourseMode = activeCourseId !== null;
  const scopeKey = activeCourseId === null ? "all" : `course-${activeCourseId}`;
  const activeCourse = useMemo(
    () =>
      activeCourseId === null
        ? null
        : courses.find((c) => c.course_id === activeCourseId) ?? null,
    [courses, activeCourseId],
  );

  // 全部课件页默认全部折叠以呈现全部课程；单门课程页默认仅展开教材（一级），折叠各章（二级）
  const defaultExpanded = useMemo(() => {
    const set = new Set<string>();
    if (activeCourse !== null) {
      for (const tb of activeCourse.textbooks) {
        set.add(`t-${activeCourse.course_id}-${tb.textbook_id}`);
      }
    }
    return set;
  }, [activeCourse]);

  const userExpanded =
    expandedOverride !== null && expandedOverride.scope === scopeKey
      ? expandedOverride.nodes
      : null;
  const expandedNodes = userExpanded ?? defaultExpanded;
  const filtering =
    query.trim() !== "" || statusFilter !== "all" || typeFilter !== "all";

  const visibleCourses = useMemo(
    () => filterCourses(courses, activeCourseId, query, statusFilter, typeFilter),
    [courses, activeCourseId, query, statusFilter, typeFilter],
  );

  const activeScopeCourses = useMemo(
    () => (activeCourse !== null ? [activeCourse] : courses),
    [activeCourse, courses],
  );
  const scopeSummary = useMemo(
    () => summarizeCourseware(activeScopeCourses),
    [activeScopeCourses],
  );

  const { rows, currentRowIndex } = useMemo(() => {
    const out: WorkspaceTreeRow[] = [];
    let currentIdx = -1;
    const baseDepthOffset = singleCourseMode ? -1 : 0;

    for (const course of visibleCourses) {
      const cKey = `c-${course.course_id}`;
      const cIds = coursePageIds(course);
      const cStats = pageStatsOf(
        course.textbooks.flatMap((t) =>
          t.chapters.flatMap((ch) => ch.sections.flatMap((s) => s.pages)),
        ),
      );
      const onCoursePath =
        runBusy && progress.courseName === course.course_name && progress.courseIndex > 0;
      const cExpanded = singleCourseMode || filtering || expandedNodes.has(cKey) || onCoursePath;
      const cDone = cStats.total > 0 && cStats.completed === cStats.total;

      if (!singleCourseMode) {
        out.push({
          kind: "course",
          key: cKey,
          depth: 0,
          course,
          pageIds: cIds,
          totalPages: cStats.total,
          completedPages: cStats.completed,
          selectedCount: cIds.filter((id) => selectedPageIds.has(id)).length,
          expanded: cExpanded,
          state: cDone ? "done" : onCoursePath ? "path" : "pending",
        });
      }
      if (!cExpanded) continue;

      for (const tb of course.textbooks) {
        const tKey = `t-${course.course_id}-${tb.textbook_id}`;
        const tIds = textbookPageIds(tb);
        const tStats = pageStatsOf(
          tb.chapters.flatMap((ch) => ch.sections.flatMap((s) => s.pages)),
        );
        const onTbPath = onCoursePath && progress.textbookName === tb.textbook_name;
        const tExpanded = filtering || expandedNodes.has(tKey) || onTbPath;
        const tDone = tStats.total > 0 && tStats.completed === tStats.total;

        out.push({
          kind: "textbook",
          key: tKey,
          depth: 1 + baseDepthOffset,
          course,
          textbook: tb,
          pageIds: tIds,
          totalPages: tStats.total,
          completedPages: tStats.completed,
          selectedCount: tIds.filter((id) => selectedPageIds.has(id)).length,
          expanded: tExpanded,
          state: tDone ? "done" : onTbPath ? "path" : "pending",
        });
        if (!tExpanded) continue;

        for (const ch of tb.chapters) {
          const chKey = `ch-${ch.chapter_id}`;
          const chIds = chapterPageIds(ch);
          const chStats = pageStatsOf(ch.sections.flatMap((s) => s.pages));
          const onChPath = onTbPath && progress.chapterName === ch.chapter_name;
          const chExpanded = filtering || expandedNodes.has(chKey) || onChPath;
          const chDone = chStats.total > 0 && chStats.completed === chStats.total;

          out.push({
            kind: "chapter",
            key: chKey,
            depth: 2 + baseDepthOffset,
            course,
            textbook: tb,
            chapter: ch,
            pageIds: chIds,
            totalPages: chStats.total,
            completedPages: chStats.completed,
            selectedCount: chIds.filter((id) => selectedPageIds.has(id)).length,
            expanded: chExpanded,
            state: chDone ? "done" : onChPath ? "path" : "pending",
          });
          if (!chExpanded) continue;

          for (const sec of ch.sections) {
            const sKey = `s-${sec.section_id}`;
            const sIds = sectionPageIds(sec);
            const sStats = pageStatsOf(sec.pages);
            const onSecPath = onChPath && progress.sectionName === sec.section_name;
            const sExpanded = filtering || expandedNodes.has(sKey) || onSecPath;
            const sDone = sStats.total > 0 && sStats.completed === sStats.total;
            const isSecCurrent = onSecPath && progress.pageName === "";
            if (isSecCurrent) {
              currentIdx = out.length;
            }

            out.push({
              kind: "section",
              key: sKey,
              depth: 3 + baseDepthOffset,
              course,
              textbook: tb,
              chapter: ch,
              section: sec,
              pageIds: sIds,
              totalPages: sStats.total,
              completedPages: sStats.completed,
              selectedCount: sIds.filter((id) => selectedPageIds.has(id)).length,
              expanded: sExpanded,
              state: isSecCurrent
                ? "current"
                : sDone
                  ? "done"
                  : onSecPath
                    ? "path"
                    : "pending",
            });
            if (!sExpanded) continue;

            for (const page of sec.pages) {
              const isPageCurrent = onSecPath && progress.pageName === page.page_name;
              if (isPageCurrent) {
                currentIdx = out.length;
              }
              out.push({
                kind: "page",
                key: `p-${page.page_id}`,
                depth: 4 + baseDepthOffset,
                course,
                textbook: tb,
                chapter: ch,
                section: sec,
                page,
                pageIds: [page.page_id],
                totalPages: 1,
                completedPages: page.is_complete ? 1 : 0,
                selectedCount: selectedPageIds.has(page.page_id) ? 1 : 0,
                state: isPageCurrent
                  ? "current"
                  : page.is_complete
                    ? "done"
                    : "pending",
              });
            }
          }
        }
      }
    }
    return { rows: out, currentRowIndex: currentIdx };
  }, [
    visibleCourses,
    singleCourseMode,
    filtering,
    expandedNodes,
    selectedPageIds,
    runBusy,
    progress,
  ]);

  useEffect(() => {
    if (runBusy && currentRowIndex >= 0) {
      listRef.current?.scrollToIndex(currentRowIndex, {
        align: "center",
        smooth: true,
      });
    }
  }, [runBusy, currentRowIndex]);

  const toggleExpand = (key: string): void => {
    setExpandedOverride((current) => {
      const base =
        current !== null && current.scope === scopeKey
          ? current.nodes
          : defaultExpanded;
      const next = new Set(base);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return { scope: scopeKey, nodes: next };
    });
  };

  const allExpandableKeys = useMemo(() => {
    const keys: string[] = [];
    for (const c of visibleCourses) {
      if (!singleCourseMode) {
        keys.push(`c-${c.course_id}`);
      }
      for (const tb of c.textbooks) {
        keys.push(`t-${c.course_id}-${tb.textbook_id}`);
        for (const ch of tb.chapters) {
          keys.push(`ch-${ch.chapter_id}`);
          for (const sec of ch.sections) {
            keys.push(`s-${sec.section_id}`);
          }
        }
      }
    }
    return keys;
  }, [visibleCourses, singleCourseMode]);

  const allExpanded =
    filtering ||
    (allExpandableKeys.length > 0 &&
      allExpandableKeys.every((key) => expandedNodes.has(key)));

  const toggleExpandAll = (): void => {
    if (allExpanded) {
      setExpandedOverride({ scope: scopeKey, nodes: new Set() });
    } else {
      setExpandedOverride({ scope: scopeKey, nodes: new Set(allExpandableKeys) });
    }
  };

  const performRemoveTarget = (target: CoursewareTarget, displayName: string): void => {
    const deletedAccountKey = activeAccountKey;
    const snapshot = cloneCourses(courses);
    const affectedIds = pageIdsForTarget(courses, target);
    const prevSelected = new Set(selectedPageIds);
    if (!removeCourseware(target, deletedAccountKey)) {
      toast.push({ title: "移除未写入，请刷新页面后重试", tone: "error" });
      return;
    }
    const versionAfterDelete = useConfigStore.getState().coursewareVersion;
    forgetPageIds(affectedIds);
    toast.push({
      title: `已移除「${displayName}」`,
      tone: "info",
      action: {
        label: "撤销",
        onClick: () => {
          if (
            restoreCoursewareSnapshot(
              snapshot,
              deletedAccountKey,
              versionAfterDelete,
            )
          ) {
            useRunStore.getState().setSelectedPageIds(prevSelected);
            toast.push({ title: "已恢复移除的课件", tone: "success" });
          } else {
            toast.push({
              title: "无法撤销本次移除",
              description: "此后课件列表已发生其他变更或正在执行任务。",
              tone: "warning",
            });
          }
        },
      },
    });
  };

  // 页面、节、章级清理支持 5 秒撤销；课程、教材或筛选隐藏页面下的整章/整节先二次确认
  const requestRemoveTarget = (target: CoursewareTarget, displayName: string): void => {
    if (busy) return;
    const totalCount = countPagesForTarget(courses, target);
    const visibleCount = filtering ? countPagesForTarget(visibleCourses, target) : totalCount;
    const hiddenCount = totalCount - visibleCount;

    if (target.kind === "course" || target.kind === "textbook") {
      const hiddenNote =
        hiddenCount > 0 ? `（含当前筛选未显示的 ${hiddenCount} 个页面）` : "";
      setDeleteConfirm({
        target,
        displayName,
        title: target.kind === "course" ? "移除整门课程？" : "移除整本教材？",
        message: `「${displayName}」及其包含的 ${totalCount} 个页面${hiddenNote}将从本地课件库移除（移除后 5 秒内可撤销，不影响平台已有学习进度）。`,
      });
      return;
    }

    if ((target.kind === "chapter" || target.kind === "section") && hiddenCount > 0) {
      setDeleteConfirm({
        target,
        displayName,
        title: target.kind === "chapter" ? "移除整章内容？" : "移除整节内容？",
        message: `当前筛选隐藏了部分页面，移除「${displayName}」会同时删去全部 ${totalCount} 个页面（含 ${hiddenCount} 个未显示页面），移除后 5 秒内可撤销。`,
      });
      return;
    }

    performRemoveTarget(target, displayName);
  };

  const confirmRemoveTarget = (): void => {
    if (deleteConfirm === null || busy) return;
    const { target, displayName } = deleteConfirm;
    setDeleteConfirm(null);
    performRemoveTarget(target, displayName);
  };

  const handleBulkDelete = (): void => {
    if (busy || selectedPageIds.size === 0) return;
    const ids = [...selectedPageIds];
    const deletedAccountKey = activeAccountKey;
    const snapshot = cloneCourses(courses);
    const prevSelected = new Set(selectedPageIds);
    if (!removePages(ids, deletedAccountKey)) {
      toast.push({ title: "移除未写入，请刷新页面后重试", tone: "error" });
      return;
    }
    const versionAfterDelete = useConfigStore.getState().coursewareVersion;
    forgetPageIds(ids);
    setBulkDeleteOpen(false);
    toast.push({
      title: `已移除 ${ids.length} 个页面`,
      tone: "info",
      action: {
        label: "撤销",
        onClick: () => {
          if (
            restoreCoursewareSnapshot(
              snapshot,
              deletedAccountKey,
              versionAfterDelete,
            )
          ) {
            useRunStore.getState().setSelectedPageIds(prevSelected);
            toast.push({ title: "已恢复移除的页面", tone: "success" });
          } else {
            toast.push({
              title: "无法撤销本次移除",
              description: "此后课件列表已发生其他变更或正在执行任务。",
              tone: "warning",
            });
          }
        },
      },
    });
  };

  const handleKeepIncompleteOnly = (): void => {
    const incompleteSet = new Set(collectPageIds(courses, true));
    const kept = [...selectedPageIds].filter((id) => incompleteSet.has(id));
    selectAllPages(kept);
  };

  const activeFilterCount =
    (statusFilter !== "all" ? 1 : 0) + (typeFilter !== "all" ? 1 : 0);

  const visibleIncompleteIds = useMemo(
    () => collectPageIds(visibleCourses, true),
    [visibleCourses],
  );
  const visibleAllIds = useMemo(
    () => collectPageIds(visibleCourses, false),
    [visibleCourses],
  );

  const renderRow = (row: WorkspaceTreeRow) => {
    const checked = row.totalPages > 0 && row.selectedCount === row.totalPages;
    const indeterminate = row.selectedCount > 0 && row.selectedCount < row.totalPages;

    if (row.kind === "page") {
      const meta = pageTypeMeta(row.page);
      const TypeIcon = meta.icon;
      return (
        <TreeRow
          key={row.key}
          depth={row.depth}
          tone="page"
          title={row.page.page_name}
          meta={meta.label}
          state={row.state}
          icon={<TypeIcon size={14} stroke={1.8} />}
          leading={
            <TriStateCheck
              checked={checked}
              disabled={busy}
              label={`勾选页面 ${row.page.page_name}`}
              onToggle={(next) => {
                togglePageIds([row.page.page_id], next);
              }}
            />
          }
          trailing={
            <>
              <span
                className={`uc-page-pill ${
                  row.state === "current"
                    ? "is-current"
                    : row.page.is_complete
                      ? "is-complete"
                      : ""
                }`}
              >
                {row.page.is_complete ? (
                  <IconCircleCheck size={13} />
                ) : (
                  <IconCircleDashed size={13} />
                )}
                <span>
                  {row.state === "current"
                    ? "处理中"
                    : row.page.is_complete
                      ? "已完成"
                      : "待完成"}
                </span>
              </span>
              <button
                type="button"
                className="uc-icon-btn uc-icon-btn--sm uc-tree-delete"
                aria-label={`移除页面 ${row.page.page_name}`}
                title="移除此页面"
                disabled={busy}
                onClick={() => {
                  requestRemoveTarget(
                    { kind: "page", pageId: row.page.page_id },
                    row.page.page_name,
                  );
                }}
              >
                <IconTrash size={14} />
              </button>
            </>
          }
        />
      );
    }

    const pct =
      row.totalPages === 0
        ? 0
        : Math.round((row.completedPages / row.totalPages) * 100);
    const title =
      row.kind === "course"
        ? row.course.course_name
        : row.kind === "textbook"
          ? row.textbook.textbook_name
          : row.kind === "chapter"
            ? row.chapter.chapter_name
            : row.section.section_name;
    const meta =
      row.kind === "course"
        ? `${row.course.textbooks.length} 教材 · ${row.completedPages}/${row.totalPages} 页`
        : row.kind === "textbook"
          ? `${row.textbook.chapters.length} 章 · ${row.completedPages}/${row.totalPages} 页`
          : row.kind === "chapter"
            ? `${row.chapter.sections.length} 节 · ${row.completedPages}/${row.totalPages} 页`
            : `${row.completedPages}/${row.totalPages} 页`;

    const target: CoursewareTarget =
      row.kind === "course"
        ? { kind: "course", courseId: row.course.course_id }
        : row.kind === "textbook"
          ? {
              kind: "textbook",
              courseId: row.course.course_id,
              textbookId: row.textbook.textbook_id,
            }
          : row.kind === "chapter"
            ? {
                kind: "chapter",
                courseId: row.course.course_id,
                textbookId: row.textbook.textbook_id,
                chapterId: row.chapter.chapter_id,
              }
            : {
                kind: "section",
                courseId: row.course.course_id,
                textbookId: row.textbook.textbook_id,
                chapterId: row.chapter.chapter_id,
                sectionId: row.section.section_id,
              };

    return (
      <TreeRow
        key={row.key}
        depth={row.depth}
        tone={row.kind}
        title={title}
        meta={meta}
        state={row.state}
        expanded={row.expanded}
        justCompleted={
          row.kind === "section" && lastCompletedSectionId === row.section.section_id
        }
        onToggle={() => {
          toggleExpand(row.key);
        }}
        leading={
          <TriStateCheck
            checked={checked}
            indeterminate={indeterminate}
            disabled={busy}
            label={`勾选 ${title}`}
            onToggle={(next) => {
              togglePageIds(row.pageIds, next);
            }}
          />
        }
        trailing={
          <>
            <span className="uc-tree__progress">
              <span
                className={`uc-tree__progress-bar ${pct === 100 ? "is-complete" : ""}`}
                aria-hidden="true"
              >
                <span style={{ width: `${pct}%` }} />
              </span>
              <span className="uc-tree__progress-text">{pct}%</span>
            </span>
            <button
              type="button"
              className="uc-icon-btn uc-icon-btn--sm uc-tree-delete"
              aria-label={`移除 ${title}`}
              title="从本地移除"
              disabled={busy}
              onClick={() => {
                requestRemoveTarget(target, title);
              }}
            >
              <IconTrash size={14} />
            </button>
          </>
        }
      />
    );
  };

  return (
    <main className="uc-pane" aria-label="课件工作区">
      {/* 顶部标题与进度摘要行 */}
      <header className="uc-pane__head">
        <div className="uc-pane__title-area">
          <h1 className="uc-pane__title" title={activeCourse?.course_name ?? "全部课件"}>
            {activeCourse !== null ? activeCourse.course_name : "全部课件"}
          </h1>
          {courses.length > 0 && (
            <div className="uc-pane__progress-inline">
              <div className="uc-pane__mini-bar" aria-hidden="true">
                <span
                  className={scopeSummary.percent === 100 ? "is-done" : ""}
                  style={{ width: `${scopeSummary.percent}%` }}
                />
              </div>
              <span className="uc-mono uc-pane__pct">
                <AnimatedNumber value={scopeSummary.percent} />%
              </span>
              <span className="uc-pane__counts uc-mono">
                {scopeSummary.completedPages}/{scopeSummary.pageCount} 页
              </span>
            </div>
          )}
        </div>

        {courses.length > 0 && (
          <div className="uc-pane__head-actions">
            <Button
              variant="secondary"
              size="sm"
              icon={<IconRefresh size={14} />}
              loading={pruning}
              disabled={runBusy}
              onClick={onRequestPrune}
            >
              同步状态
            </Button>
          </div>
        )}
      </header>

      {courses.length === 0 ? (
        <section className="uc-pane__no-match" aria-label="站点配置提示">
          <IconAlertTriangle size={26} />
          <strong>当前账号关联的站点已不可用</strong>
          <p>请通过左下角账号管理切换其他账号，或重新配置对应自定义站点。</p>
        </section>
      ) : (
        <>
          {/* 移动端紧凑单行操作栏: 左同步状态，右搜索与筛选按需弹出 */}
          <div className="uc-pane__mobile-actions">
            <Button
              variant="secondary"
              size="sm"
              icon={<IconRefresh size={14} />}
              loading={pruning}
              disabled={runBusy}
              onClick={onRequestPrune}
            >
              同步状态
            </Button>
            <div className="uc-pane__mobile-action-btns">
              <button
                type="button"
                className={`uc-pane__mobile-chip ${
                  mobileSearchOpen || query.trim() !== "" ? "is-active" : ""
                }`}
                aria-expanded={mobileSearchOpen}
                onClick={() => {
                  setMobileSearchOpen((prev) => !prev);
                }}
              >
                <IconSearch size={14} />
                <span>搜索</span>
                {query.trim() !== "" && <i className="uc-pane__chip-dot" />}
              </button>
              <button
                type="button"
                className={`uc-pane__mobile-chip ${
                  mobileFilterOpen || activeFilterCount > 0 ? "is-active" : ""
                }`}
                aria-expanded={mobileFilterOpen}
                onClick={() => {
                  setMobileFilterOpen((prev) => !prev);
                }}
              >
                <IconFilter size={14} />
                <span>筛选</span>
                {activeFilterCount > 0 && (
                  <em className="uc-mono">{activeFilterCount}</em>
                )}
              </button>
            </div>
          </div>

          {/* 移动端按需弹出的搜索输入行 */}
          <AnimatePresence initial={false}>
            {mobileSearchOpen && (
              <motion.div
                className="uc-pane__mobile-search"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.16 }}
              >
                <div className="uc-pane__mobile-search-inner">
                  <div className="uc-search uc-pane__mobile-search-box">
                    <IconSearch size={15} />
                    <input
                      ref={mobileSearchRef}
                      type="search"
                      placeholder="搜索章节、小节或页面…"
                      value={query}
                      onChange={(event) => {
                        setQuery(event.currentTarget.value);
                      }}
                    />
                    {query !== "" && (
                      <button
                        type="button"
                        aria-label="清空搜索"
                        onClick={() => {
                          setQuery("");
                        }}
                      >
                        <IconX size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 桌面端统一单行工具条: 搜索、快捷勾选、筛选、单按钮展开收起 */}
          <div className="uc-pane__toolbar">
            <div className="uc-search uc-pane__search">
              <IconSearch size={15} />
              <input
                type="search"
                placeholder="搜索章节、小节或页面…"
                value={query}
                onChange={(event) => {
                  setQuery(event.currentTarget.value);
                }}
              />
              {query !== "" && (
                <button
                  type="button"
                  aria-label="清空搜索"
                  onClick={() => {
                    setQuery("");
                  }}
                >
                  <IconX size={13} />
                </button>
              )}
            </div>

            {/* 桌面端内联筛选组: 共享元素弹簧滑动胶囊 */}
            <div className="uc-pane__filters-desktop">
              <div className="uc-segmented" role="radiogroup" aria-label="完成状态筛选">
                {(
                  [
                    ["all", "全部"],
                    ["incomplete", "待完成"],
                    ["complete", "已完成"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    role="radio"
                    aria-checked={statusFilter === val}
                    className={statusFilter === val ? "is-active" : ""}
                    onClick={() => {
                      setStatusFilter(val);
                    }}
                  >
                    {statusFilter === val && (
                      <motion.span
                        layoutId="uc-status-filter-pill"
                        className="uc-segmented__pill"
                        transition={{ type: "spring", stiffness: 520, damping: 36 }}
                      />
                    )}
                    <span className="uc-segmented__label">{label}</span>
                  </button>
                ))}
              </div>

              <div className="uc-segmented" role="radiogroup" aria-label="内容类型筛选">
                {(
                  [
                    ["all", "全类型"],
                    ["video", "视频"],
                    ["question", "题目"],
                    ["document", "文档"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    role="radio"
                    aria-checked={typeFilter === val}
                    className={typeFilter === val ? "is-active" : ""}
                    onClick={() => {
                      setTypeFilter(val);
                    }}
                  >
                    {typeFilter === val && (
                      <motion.span
                        layoutId="uc-type-filter-pill"
                        className="uc-segmented__pill"
                        transition={{ type: "spring", stiffness: 520, damping: 36 }}
                      />
                    )}
                    <span className="uc-segmented__label">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 移动端紧凑筛选切换钮 */}
            <button
              type="button"
              className={`uc-pane__filter-toggle ${
                mobileFilterOpen || activeFilterCount > 0 ? "is-active" : ""
              }`}
              aria-expanded={mobileFilterOpen}
              onClick={() => {
                setMobileFilterOpen((prev) => !prev);
              }}
            >
              <IconFilter size={14} />
              <span>筛选</span>
              {activeFilterCount > 0 && (
                <em className="uc-mono">{activeFilterCount}</em>
              )}
            </button>

            <div className="uc-pane__tree-tools">
              <button
                type="button"
                className="uc-pane__quick-pick"
                disabled={busy || visibleIncompleteIds.length === 0}
                onClick={() => {
                  selectAllPages(visibleIncompleteIds);
                }}
              >
                选待刷 ({visibleIncompleteIds.length})
              </button>
              <button
                type="button"
                className="uc-pane__quick-pick"
                disabled={busy || visibleAllIds.length === 0}
                onClick={() => {
                  selectAllPages(visibleAllIds);
                }}
              >
                全选
              </button>
              <button
                type="button"
                className={`uc-fold-toggle ${allExpanded ? "is-expanded" : ""}`}
                aria-expanded={allExpanded}
                title={allExpanded ? "收起全部层级" : "展开全部层级"}
                disabled={filtering || allExpandableKeys.length === 0}
                onClick={toggleExpandAll}
              >
                <IconChevronDown size={14} className="uc-fold-toggle__icon" />
                <span>{allExpanded ? "收起全部" : "展开全部"}</span>
              </button>
            </div>
          </div>

          {/* 移动端折叠筛选项面板 */}
          <AnimatePresence initial={false}>
            {mobileFilterOpen && (
              <motion.div
                className="uc-pane__mobile-filters"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.16 }}
              >
                <div className="uc-pane__mobile-filters-inner">
                  <div className="uc-segmented" role="radiogroup" aria-label="完成状态筛选">
                    {(
                      [
                        ["all", "全部"],
                        ["incomplete", "待完成"],
                        ["complete", "已完成"],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        role="radio"
                        aria-checked={statusFilter === val}
                        className={statusFilter === val ? "is-active" : ""}
                        onClick={() => {
                          setStatusFilter(val);
                        }}
                      >
                        {statusFilter === val && (
                          <motion.span
                            layoutId="uc-mobile-status-filter-pill"
                            className="uc-segmented__pill"
                            transition={{ type: "spring", stiffness: 520, damping: 36 }}
                          />
                        )}
                        <span className="uc-segmented__label">{label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="uc-segmented" role="radiogroup" aria-label="内容类型筛选">
                    {(
                      [
                        ["all", "全类型"],
                        ["video", "视频"],
                        ["question", "题目"],
                        ["document", "文档"],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        role="radio"
                        aria-checked={typeFilter === val}
                        className={typeFilter === val ? "is-active" : ""}
                        onClick={() => {
                          setTypeFilter(val);
                        }}
                      >
                        {typeFilter === val && (
                          <motion.span
                            layoutId="uc-mobile-type-filter-pill"
                            className="uc-segmented__pill"
                            transition={{ type: "spring", stiffness: 520, damping: 36 }}
                          />
                        )}
                        <span className="uc-segmented__label">{label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="uc-pane__mobile-quick-row">
                    <button
                      type="button"
                      className="uc-pane__quick-pick"
                      disabled={busy || visibleIncompleteIds.length === 0}
                      onClick={() => {
                        selectAllPages(visibleIncompleteIds);
                      }}
                    >
                      选待刷 ({visibleIncompleteIds.length})
                    </button>
                    <button
                      type="button"
                      className="uc-pane__quick-pick"
                      disabled={busy || visibleAllIds.length === 0}
                      onClick={() => {
                        selectAllPages(visibleAllIds);
                      }}
                    >
                      全选当前
                    </button>
                    <button
                      type="button"
                      className={`uc-fold-toggle ${allExpanded ? "is-expanded" : ""}`}
                      aria-expanded={allExpanded}
                      disabled={filtering || allExpandableKeys.length === 0}
                      onClick={toggleExpandAll}
                    >
                      <IconChevronDown size={14} className="uc-fold-toggle__icon" />
                      <span>{allExpanded ? "收起全部" : "展开全部"}</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 课件树虚拟滚动主列表 */}
          <div className="uc-pane__tree-wrap">
            {rows.length === 0 ? (
              <div className="uc-pane__no-match">
                <IconSearch size={24} />
                <strong>没有符合条件的课件节点</strong>
                <p>调整搜索词或重置筛选条件即可查看全部课件。</p>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setStatusFilter("all");
                    setTypeFilter("all");
                  }}
                >
                  清空筛选条件
                </Button>
              </div>
            ) : (
              <VList
                ref={listRef}
                data={rows}
                className="uc-pane__vlist"
              >
                {renderRow}
              </VList>
            )}

            {/* 选区整理浮动条: 专注选区裁剪与本地清理，启动入口由右侧执行面板唯一承担 */}
            <AnimatePresence initial={false}>
              {selectedPageIds.size > 0 && !busy && (
                <motion.div
                  className="uc-context-bar"
                  initial={{ opacity: 0, y: 16, scale: 0.96, x: "-50%" }}
                  animate={{ opacity: 1, y: 0, scale: 1, x: "-50%" }}
                  exit={{ opacity: 0, y: 14, scale: 0.96, x: "-50%" }}
                  transition={{ type: "spring", stiffness: 460, damping: 32 }}
                >
                  <span className="uc-context-bar__count">
                    <IconCheck size={14} stroke={2.6} />
                    <span>
                      已选 <strong className="uc-mono">{selectedPageIds.size}</strong> 页
                    </span>
                  </span>
                  <span className="uc-context-bar__sep" aria-hidden="true" />
                  <div className="uc-context-bar__actions">
                    <button
                      type="button"
                      className="uc-context-bar__btn"
                      onClick={handleKeepIncompleteOnly}
                    >
                      仅留待完成
                    </button>
                    <button
                      type="button"
                      className="uc-context-bar__btn"
                      onClick={clearSelectedPages}
                    >
                      取消选择
                    </button>
                    <span className="uc-context-bar__sep" aria-hidden="true" />
                    <button
                      type="button"
                      className="uc-context-bar__btn uc-context-bar__btn--danger"
                      onClick={() => {
                        setBulkDeleteOpen(true);
                      }}
                    >
                      <IconTrash size={13} />
                      <span>移除所选</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </>
      )}

      <ConfirmDialog
        open={deleteConfirm !== null}
        onClose={() => {
          setDeleteConfirm(null);
        }}
        onConfirm={confirmRemoveTarget}
        title={deleteConfirm?.title ?? "确认移除"}
        danger
        confirmText="确认移除"
      >
        {deleteConfirm?.message}
      </ConfirmDialog>

      <ConfirmDialog
        open={bulkDeleteOpen}
        onClose={() => {
          setBulkDeleteOpen(false);
        }}
        onConfirm={handleBulkDelete}
        title={`移除选中的 ${selectedPageIds.size} 个页面？`}
        danger
        confirmText="确认移除"
      >
        选中的页面会从本地课件库移除（移除后 5 秒内可撤销，且不影响平台记录）。若章节变空会自动清理空容器。
      </ConfirmDialog>
    </main>
  );
}
