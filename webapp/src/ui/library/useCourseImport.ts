import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  createErrorDetail,
  formatErrorDetail,
  formatRawResponse,
  type AppErrorDetail,
} from "@/error/report";
import { collectPageIds } from "@/logic/courseware/tree";
import type { ModelCourse } from "@/schema/domain/course";
import type { ConfigProgress } from "@/schema/domain/progress";
import type { Site } from "@/schema/domain/site";
import type { StudentCourse } from "@/schema/protocol/courseList";
import type { CourseTextbook } from "@/schema/protocol/textbookList";
import { selectActiveUser, useConfigStore } from "@/state/configStore";
import { useRunStore } from "@/state/runStore";
import {
  configureCourseware,
  listAvailableCourses,
  listCourseTextbooks,
  type CourseTextbookGroup,
} from "@/usecases/configureCourseware";
import { usePorts } from "@/ui/app/ports";
import { useToast } from "@/ui/common/toast";
import { acquireWakeLock, releaseWakeLock } from "@/ui/common/wakeLock";

export type ImportMode = "pick" | "sync";
export type ImportCourseFilter = "all" | "new" | "imported";

export interface TextbookCacheEntry {
  status: "loading" | "ready" | "error";
  textbooks: CourseTextbook[];
  error?: AppErrorDetail;
}

export interface SyncMetrics {
  courses: number;
  textbooks: number;
  chapters: number;
  pages: number;
  skipped: number;
}

export const collectExpandableSyncNodeIds = (
  courses: ReadonlyArray<ModelCourse>,
): string[] => {
  const ids: string[] = [];
  for (const course of courses) {
    if (course.textbooks.length > 0) {
      ids.push(`c-${course.course_id}`);
    }
    for (const tb of course.textbooks) {
      if (tb.chapters.length > 0) {
        ids.push(`t-${course.course_id}-${tb.textbook_id}`);
      }
      for (const ch of tb.chapters) {
        if (ch.sections.length > 0) {
          ids.push(`ch-${ch.chapter_id}`);
        }
      }
    }
  }
  return ids;
};

export const resolveDisplayedSyncCourses = (
  groups: ReadonlyArray<CourseTextbookGroup>,
  coursesSnapshot: ReadonlyArray<ModelCourse> | null,
  result: ReadonlyArray<ModelCourse> | null,
): ModelCourse[] => {
  if (result !== null) {
    return [...result];
  }
  if (coursesSnapshot !== null && coursesSnapshot.length > 0) {
    return [...coursesSnapshot];
  }
  return groups.map(({ course, textbooks }) => ({
    course_id: course.id,
    course_name: course.name,
    class_id: course.classId,
    class_user_id: course.classUserId,
    teacher_name: course.teacherName,
    class_name: course.className,
    textbooks: textbooks.map((tb) => ({
      textbook_id: tb.courseId,
      textbook_name: tb.name,
      status: tb.status,
      limit: tb.limit,
      chapters: [],
    })),
  }));
};

export const textbookKey = (courseId: number, textbookId: number): string =>
  `${courseId}-${textbookId}`;

export const SYNC_PHASE_LABELS: Record<NonNullable<ConfigProgress["phase"]>, string> = {
  directory: "读取教材章节目录…",
  content: "解析章节结构与页面列表…",
  record: "查询各小节学习记录…",
  answers: "拉取随堂测验参考答案…",
};

const estimateSyncPercent = (
  progress: ConfigProgress | null,
  done: boolean,
): number => {
  if (done) return 100;
  if (progress === null || progress.courseTotal <= 0) return 6;
  const courseSpan = 1 / progress.courseTotal;
  const completedCourses = Math.max(0, progress.courseIndex - 1) * courseSpan;
  const tbTotal = Math.max(1, progress.textbookTotal);
  const tbSpan = courseSpan / tbTotal;
  const completedTbs = Math.max(0, progress.textbookIndex - 1) * tbSpan;
  const chTotal = Math.max(1, progress.chapterTotal);
  const chRatio =
    progress.chapterTotal > 0
      ? Math.max(0, progress.chapterIndex - 0.5) / chTotal
      : 0.25;
  const raw = (completedCourses + completedTbs + chRatio * tbSpan) * 100;
  return Math.min(97, Math.max(8, Math.round(raw)));
};

const countSyncMetrics = (
  courses: ReadonlyArray<ModelCourse> | null,
  groups: ReadonlyArray<CourseTextbookGroup>,
  skippedTextbooks: ReadonlySet<number>,
  skippedChapters: ReadonlySet<number>,
): SyncMetrics => {
  if (courses === null) {
    const tbCount = groups.reduce((sum, g) => sum + g.textbooks.length, 0);
    return {
      courses: groups.length,
      textbooks: tbCount,
      chapters: 0,
      pages: 0,
      skipped: skippedTextbooks.size + skippedChapters.size,
    };
  }
  let textbooks = 0;
  let chapters = 0;
  let pages = 0;
  for (const c of courses) {
    for (const tb of c.textbooks) {
      if (!skippedTextbooks.has(tb.textbook_id)) {
        textbooks += 1;
      }
      for (const ch of tb.chapters) {
        if (!skippedChapters.has(ch.chapter_id)) {
          chapters += 1;
        }
        for (const sec of ch.sections) {
          pages += sec.pages.length;
        }
      }
    }
  }
  return {
    courses: courses.length,
    textbooks,
    chapters,
    pages,
    skipped: skippedTextbooks.size + skippedChapters.size,
  };
};

export interface UseCourseImportOptions {
  active: boolean;
  accountKey: string;
  site: Site | null;
  token: string;
  onStartSync?: () => void;
  onFinishToWorkspace: (imported: ReadonlyArray<ModelCourse>, autoRedirect: boolean) => void;
}

/** 课件导入全流程状态机: 供三栏主画布与右侧观测诊断面板共享消费 */
export function useCourseImport({
  active,
  accountKey,
  site,
  token,
  onStartSync,
  onFinishToWorkspace,
}: UseCourseImportOptions) {
  const activeUser = useConfigStore(selectActiveUser);
  const appendCourseware = useConfigStore((state) => state.appendCourseware);
  const ports = usePorts();
  const toast = useToast();

  const [mode, setMode] = useState<ImportMode>("pick");
  const [courses, setCourses] = useState<StudentCourse[] | null>(null);
  const [coursesStatus, setCoursesStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [coursesError, setCoursesError] = useState<AppErrorDetail | null>(null);
  const [courseQuery, setCourseQuery] = useState("");
  const [courseFilter, setCourseFilter] = useState<ImportCourseFilter>("all");
  const [selectedCourseIds, setSelectedCourseIds] = useState<Set<number>>(new Set());
  const [textbookCache, setTextbookCache] = useState<Record<number, TextbookCacheEntry>>({});
  const [selectedTextbooks, setSelectedTextbooks] = useState<Set<string>>(new Set());

  const [configuring, setConfiguring] = useState(false);
  const [configProgress, setConfigProgress] = useState<ConfigProgress | null>(null);
  const [coursesSnapshot, setCoursesSnapshot] = useState<ReadonlyArray<ModelCourse> | null>(null);
  const [skippedChapterIds, setSkippedChapterIds] = useState<Set<number>>(new Set());
  const [skippedTextbookIds, setSkippedTextbookIds] = useState<Set<number>>(new Set());
  const [configError, setConfigError] = useState<AppErrorDetail | null>(null);
  const [configuredCourses, setConfiguredCourses] = useState<ModelCourse[] | null>(null);
  const [selectedGroups, setSelectedGroups] = useState<CourseTextbookGroup[]>([]);
  const [autoEnteringState, setAutoEnteringState] = useState(false);

  const [copiedFullId, setCopiedFullId] = useState<number | null>(null);
  const [copiedRaw, setCopiedRaw] = useState(false);
  const [drawerError, setDrawerError] = useState<AppErrorDetail | null>(null);

  const mountedRef = useRef(true);
  const activeRef = useRef(active);
  const activeAccountRef = useRef(accountKey);
  const selectedCourseIdsRef = useRef(selectedCourseIds);
  const autoTimerRef = useRef<number | null>(null);
  const loadedIdentityRef = useRef<string | null>(null);
  const prevActiveRef = useRef(active);
  const requestSeqRef = useRef(0);
  const textbookSeqRef = useRef<Map<number, number>>(new Map());
  const syncSeqRef = useRef(0);

  useEffect(() => {
    activeRef.current = active;
    activeAccountRef.current = accountKey;
    selectedCourseIdsRef.current = selectedCourseIds;
  }, [active, accountKey, selectedCourseIds]);

  const autoEntering = active && autoEnteringState;
  const coursesLoading = coursesStatus === "loading";
  const identityKey =
    site === null ? "" : `${accountKey}::${site.ref}::${site.course_api}::${token}`;

  const importedCourseIds = useMemo(
    () => new Set((activeUser?.courses ?? []).map((c) => c.course_id)),
    [activeUser],
  );
  const importedTextbookKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const c of activeUser?.courses ?? []) {
      for (const tb of c.textbooks) {
        keys.add(textbookKey(c.course_id, tb.textbook_id));
      }
    }
    return keys;
  }, [activeUser]);

  const clearAutoTimer = useCallback((): void => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearAutoTimer();
      releaseWakeLock("wizard-configure");
    };
  }, [clearAutoTimer]);

  const fetchCourses = useCallback(
    async (force = false): Promise<void> => {
      if (site === null) return;
      if (
        !force &&
        loadedIdentityRef.current === identityKey &&
        coursesStatus !== "idle"
      ) {
        return;
      }
      const startedAccountKey = accountKey;
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;
      loadedIdentityRef.current = identityKey;
      setCoursesStatus("loading");
      setCoursesError(null);
      const result = await listAvailableCourses(
        ports.configure({ onConfigProgress: () => {} }),
        site,
        token,
      );
      if (
        !mountedRef.current ||
        requestSeqRef.current !== seq ||
        activeAccountRef.current !== startedAccountKey
      ) {
        return;
      }
      if (result.status === "failed") {
        setCoursesStatus("error");
        setCoursesError(result.error);
        return;
      }
      setCoursesStatus("ready");
      setCourses(result.data);
    },
    [site, accountKey, identityKey, coursesStatus, ports, token],
  );

  // 账号或站点切换时清空缓存并重置状态
  useEffect(() => {
    if (loadedIdentityRef.current !== null && loadedIdentityRef.current !== identityKey) {
      clearAutoTimer();
      requestSeqRef.current += 1;
      syncSeqRef.current += 1;
      textbookSeqRef.current.clear();
      loadedIdentityRef.current = null;
      setMode("pick");
      setCourses(null);
      setCoursesStatus("idle");
      setCoursesError(null);
      setSelectedCourseIds(new Set());
      setTextbookCache({});
      setSelectedTextbooks(new Set());
      setConfiguring(false);
      setConfigProgress(null);
      setCoursesSnapshot(null);
      setSkippedChapterIds(new Set());
      setSkippedTextbookIds(new Set());
      setConfigError(null);
      setConfiguredCourses(null);
      setSelectedGroups([]);
      setAutoEnteringState(false);
    }
  }, [identityKey, clearAutoTimer]);

  // 切入导入视图时按需拉取课程；切出时立即取消自动跳转计时器
  useEffect(() => {
    const justEntered = active && !prevActiveRef.current;
    prevActiveRef.current = active;
    if (!active) {
      clearAutoTimer();
      return;
    }
    if (site === null) {
      return;
    }
    if (justEntered && !configuring && configuredCourses !== null) {
      clearAutoTimer();
      setMode("pick");
      setSelectedCourseIds(new Set());
      setSelectedTextbooks(new Set());
      setConfigProgress(null);
      setCoursesSnapshot(null);
      setSkippedChapterIds(new Set());
      setSkippedTextbookIds(new Set());
      setConfigError(null);
      setConfiguredCourses(null);
      setSelectedGroups([]);
      setAutoEnteringState(false);
    }
    if (coursesStatus === "idle" || loadedIdentityRef.current !== identityKey) {
      void fetchCourses(false);
    }
  }, [
    active,
    site,
    configuring,
    configuredCourses,
    identityKey,
    coursesStatus,
    fetchCourses,
    clearAutoTimer,
  ]);

  const loadTextbooksForCourse = useCallback(
    async (course: StudentCourse): Promise<void> => {
      if (site === null) return;
      const startedAccountKey = accountKey;
      const seq = (textbookSeqRef.current.get(course.id) ?? 0) + 1;
      textbookSeqRef.current.set(course.id, seq);
      setTextbookCache((cur) => ({
        ...cur,
        [course.id]: { status: "loading", textbooks: [] },
      }));
      const result = await listCourseTextbooks(
        ports.configure({ onConfigProgress: () => {} }),
        site,
        token,
        [course],
      );
      if (
        !mountedRef.current ||
        textbookSeqRef.current.get(course.id) !== seq ||
        activeAccountRef.current !== startedAccountKey
      ) {
        return;
      }
      if (result.status === "failed") {
        setTextbookCache((cur) => ({
          ...cur,
          [course.id]: { status: "error", textbooks: [], error: result.error },
        }));
        return;
      }
      const list = result.data[0]?.textbooks ?? [];
      setTextbookCache((cur) => ({
        ...cur,
        [course.id]: { status: "ready", textbooks: list },
      }));
      if (selectedCourseIdsRef.current.has(course.id)) {
        setSelectedTextbooks((cur) => {
          const next = new Set(cur);
          for (const tb of list) {
            next.add(textbookKey(course.id, tb.courseId));
          }
          return next;
        });
      }
    },
    [ports, site, token, accountKey],
  );

  const toggleCourse = useCallback(
    (course: StudentCourse): void => {
      const willSelect = !selectedCourseIds.has(course.id);
      setSelectedCourseIds((current) => {
        const next = new Set(current);
        if (willSelect) next.add(course.id);
        else next.delete(course.id);
        return next;
      });

      if (willSelect) {
        const cached = textbookCache[course.id];
        if (cached === undefined || cached.status === "error") {
          void loadTextbooksForCourse(course);
        } else if (cached.status === "ready") {
          setSelectedTextbooks((cur) => {
            const next = new Set(cur);
            for (const tb of cached.textbooks) {
              next.add(textbookKey(course.id, tb.courseId));
            }
            return next;
          });
        }
      } else {
        setSelectedTextbooks((cur) => {
          const next = new Set(cur);
          for (const key of cur) {
            if (key.startsWith(`${course.id}-`)) next.delete(key);
          }
          return next;
        });
      }
    },
    [selectedCourseIds, textbookCache, loadTextbooksForCourse],
  );

  const filteredCourses = useMemo(() => {
    const q = courseQuery.trim().toLowerCase();
    return (courses ?? []).filter((course) => {
      const imported = importedCourseIds.has(course.id);
      if (courseFilter === "new" && imported) return false;
      if (courseFilter === "imported" && !imported) return false;
      if (q === "") return true;
      return (
        course.name.toLowerCase().includes(q) ||
        course.teacherName.toLowerCase().includes(q) ||
        course.className.toLowerCase().includes(q)
      );
    });
  }, [courses, courseQuery, courseFilter, importedCourseIds]);

  const clearSelectedCourses = useCallback((): void => {
    setSelectedCourseIds(new Set());
    setSelectedTextbooks(new Set());
  }, []);

  const toggleTextbook = useCallback((key: string): void => {
    setSelectedTextbooks((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const toggleCourseTextbooks = useCallback(
    (courseId: number, textbooks: CourseTextbook[]): void => {
      const keys = textbooks.map((tb) => textbookKey(courseId, tb.courseId));
      const allSelected = keys.every((k) => selectedTextbooks.has(k));
      setSelectedTextbooks((cur) => {
        const next = new Set(cur);
        for (const k of keys) {
          if (allSelected) next.delete(k);
          else next.add(k);
        }
        return next;
      });
    },
    [selectedTextbooks],
  );

  const selectedCoursesList = useMemo(
    () => (courses ?? []).filter((c) => selectedCourseIds.has(c.id)),
    [courses, selectedCourseIds],
  );

  const anyTextbookLoading = selectedCoursesList.some(
    (c) => textbookCache[c.id]?.status === "loading",
  );

  const selectedTextbookCount = useMemo(() => {
    let count = 0;
    for (const c of selectedCoursesList) {
      const entry = textbookCache[c.id];
      if (entry?.status === "ready") {
        for (const tb of entry.textbooks) {
          if (selectedTextbooks.has(textbookKey(c.id, tb.courseId))) {
            count += 1;
          }
        }
      }
    }
    return count;
  }, [selectedCoursesList, textbookCache, selectedTextbooks]);

  const buildGroups = useCallback((): CourseTextbookGroup[] => {
    return selectedCoursesList
      .map((course) => {
        const entry = textbookCache[course.id];
        const tbs =
          entry?.status === "ready"
            ? entry.textbooks.filter((tb) =>
                selectedTextbooks.has(textbookKey(course.id, tb.courseId)),
              )
            : [];
        return { course, textbooks: tbs };
      })
      .filter((g) => g.textbooks.length > 0);
  }, [selectedCoursesList, textbookCache, selectedTextbooks]);

  const startConfigure = useCallback(
    async (
      overrideSkippedChapters?: Set<number>,
      overrideSkippedTextbooks?: Set<number>,
    ): Promise<void> => {
      if (site === null) return;
      const groups = buildGroups();
      if (groups.length === 0) return;

      const startedAccountKey = accountKey;
      const syncSeq = syncSeqRef.current + 1;
      syncSeqRef.current = syncSeq;
      const currentSkippedChapters = overrideSkippedChapters ?? skippedChapterIds;
      const currentSkippedTextbooks = overrideSkippedTextbooks ?? skippedTextbookIds;

      clearAutoTimer();
      onStartSync?.();
      acquireWakeLock("wizard-configure");
      setMode("sync");
      setConfiguring(true);
      setConfigError(null);
      setConfigProgress(null);
      setConfiguredCourses(null);
      setAutoEnteringState(false);
      setSelectedGroups(groups);

      try {
        const result = await configureCourseware(
          ports.configure({
            onConfigProgress: (value, snap) => {
              if (
                !mountedRef.current ||
                syncSeqRef.current !== syncSeq ||
                activeAccountRef.current !== startedAccountKey
              ) {
                return;
              }
              setConfigProgress(value);
              if (snap !== undefined) setCoursesSnapshot(snap);
            },
          }),
          site,
          token,
          groups,
          {
            skippedChapterIds: currentSkippedChapters,
            skippedTextbookIds: currentSkippedTextbooks,
          },
        );
        if (
          !mountedRef.current ||
          syncSeqRef.current !== syncSeq ||
          activeAccountRef.current !== startedAccountKey
        ) {
          return;
        }
        if (result.status === "failed") {
          setConfigError(result.error);
          return;
        }
        if (!appendCourseware(result.data, startedAccountKey)) {
          if (useConfigStore.getState().config.active_user !== startedAccountKey) {
            return;
          }
          setConfigError(
            createErrorDetail({
              title: "课件没有写入",
              message: "配置已在其他标签页更新，本次同步的课件未保存，请刷新页面后重试。",
            }),
          );
          return;
        }
        setConfiguredCourses(result.data);
        const latestCourses = selectActiveUser(useConfigStore.getState())?.courses ?? [];
        const validPageIds = new Set(collectPageIds(latestCourses, false));
        const newIncompleteIds = collectPageIds(result.data, true);
        const nextSelected = new Set<number>();
        for (const id of useRunStore.getState().selectedPageIds) {
          if (validPageIds.has(id)) {
            nextSelected.add(id);
          }
        }
        for (const id of newIncompleteIds) {
          if (validPageIds.has(id)) {
            nextSelected.add(id);
          }
        }
        useRunStore.getState().setSelectedPageIds(nextSelected);

        const totalSkipped = currentSkippedChapters.size + currentSkippedTextbooks.size;
        if (totalSkipped === 0) {
          const finalMetrics = countSyncMetrics(
            result.data,
            groups,
            currentSkippedTextbooks,
            currentSkippedChapters,
          );
          setAutoEnteringState(true);
          autoTimerRef.current = window.setTimeout(() => {
            if (
              !mountedRef.current ||
              !activeRef.current ||
              activeAccountRef.current !== startedAccountKey
            ) {
              return;
            }
            setAutoEnteringState(false);
            toast.push({
              title: `已导入 ${finalMetrics.courses} 门课 · ${finalMetrics.pages} 个页面`,
              description:
                newIncompleteIds.length > 0
                  ? `已为你自动勾选 ${newIncompleteIds.length} 个待完成页面`
                  : "所有同步页面当前均已完成",
              tone: "success",
            });
            onFinishToWorkspace(result.data, true);
          }, 720);
        }
      } finally {
        if (mountedRef.current && syncSeqRef.current === syncSeq) {
          setConfiguring(false);
        }
        releaseWakeLock("wizard-configure");
      }
    },
    [
      site,
      accountKey,
      buildGroups,
      skippedChapterIds,
      skippedTextbookIds,
      clearAutoTimer,
      onStartSync,
      ports,
      token,
      appendCourseware,
      toast,
      onFinishToWorkspace,
    ],
  );

  const handleSkipTarget = useCallback(
    (kind: "chapter" | "textbook", id: number): void => {
      if (kind === "chapter") {
        const next = new Set(skippedChapterIds);
        next.add(id);
        setSkippedChapterIds(next);
        setConfigError(null);
        void startConfigure(next, skippedTextbookIds);
      } else {
        const next = new Set(skippedTextbookIds);
        next.add(id);
        setSkippedTextbookIds(next);
        setConfigError(null);
        void startConfigure(skippedChapterIds, next);
      }
    },
    [skippedChapterIds, skippedTextbookIds, startConfigure],
  );

  const backToPick = useCallback((): void => {
    if (configuring) return;
    clearAutoTimer();
    const hadResult = configuredCourses !== null;
    setMode("pick");
    setAutoEnteringState(false);
    setConfigError(null);
    setConfiguredCourses(null);
    setCoursesSnapshot(null);
    setConfigProgress(null);
    setSkippedChapterIds(new Set());
    setSkippedTextbookIds(new Set());
    setSelectedGroups([]);
    if (hadResult) {
      setSelectedCourseIds(new Set());
      setSelectedTextbooks(new Set());
    }
  }, [configuring, clearAutoTimer, configuredCourses]);

  const enterWorkspaceWithImported = useCallback((): void => {
    if (configuring) return;
    clearAutoTimer();
    setAutoEnteringState(false);
    onFinishToWorkspace(configuredCourses ?? [], false);
  }, [configuring, clearAutoTimer, configuredCourses, onFinishToWorkspace]);

  const handleCopyFullError = useCallback(
    async (detail: AppErrorDetail): Promise<void> => {
      try {
        await navigator.clipboard.writeText(formatErrorDetail(detail));
        setCopiedFullId(detail.id);
        toast.push({ title: "完整错误日志已复制", tone: "success" });
      } catch (err) {
        toast.push({
          title: "复制日志未能成功",
          description: err instanceof Error ? err.message : String(err),
          tone: "error",
        });
      }
    },
    [toast],
  );

  const handleCopyRaw = useCallback(
    async (raw: string): Promise<void> => {
      try {
        await navigator.clipboard.writeText(formatRawResponse(raw));
        setCopiedRaw(true);
        window.setTimeout(() => {
          setCopiedRaw(false);
        }, 2000);
        toast.push({ title: "原始响应已复制", tone: "success" });
      } catch (err) {
        toast.push({
          title: "复制原始响应未能成功",
          description: err instanceof Error ? err.message : String(err),
          tone: "error",
        });
      }
    },
    [toast],
  );

  const syncDone = !configuring && configuredCourses !== null && configError === null;
  const syncPercent = estimateSyncPercent(configProgress, syncDone);
  const metrics = useMemo(
    () =>
      countSyncMetrics(
        configuredCourses ?? coursesSnapshot,
        selectedGroups,
        skippedTextbookIds,
        skippedChapterIds,
      ),
    [
      configuredCourses,
      coursesSnapshot,
      selectedGroups,
      skippedTextbookIds,
      skippedChapterIds,
    ],
  );

  const skipTarget =
    configError !== null &&
    configError.targetId !== undefined &&
    (configError.targetKind === "chapter" || configError.targetKind === "textbook")
      ? { kind: configError.targetKind, id: configError.targetId }
      : null;

  return {
    mode,
    courses,
    coursesLoading,
    coursesError,
    courseQuery,
    setCourseQuery,
    courseFilter,
    setCourseFilter,
    filteredCourses,
    importedCourseIds,
    importedTextbookKeys,
    selectedCourseIds,
    selectedCoursesList,
    textbookCache,
    selectedTextbooks,
    selectedTextbookCount,
    anyTextbookLoading,
    configuring,
    configProgress,
    coursesSnapshot,
    skippedChapterIds,
    skippedTextbookIds,
    configError,
    configuredCourses,
    selectedGroups,
    autoEntering,
    syncDone,
    syncPercent,
    metrics,
    skipTarget,
    copiedFullId,
    copiedRaw,
    drawerError,
    setDrawerError,
    refreshCourses: () => {
      void fetchCourses(true);
    },
    loadTextbooksForCourse,
    toggleCourse,
    clearSelectedCourses,
    toggleTextbook,
    toggleCourseTextbooks,
    startConfigure,
    handleSkipTarget,
    backToPick,
    enterWorkspaceWithImported,
    handleCopyFullError,
    handleCopyRaw,
  };
}

export type CourseImportController = ReturnType<typeof useCourseImport>;
