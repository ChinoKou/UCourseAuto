import { Dialog } from "@base-ui/react/dialog";
import {
  IconAdjustmentsHorizontal,
  IconAlertTriangle,
  IconArrowRight,
  IconMenu2,
  IconPlayerPlay,
  IconX,
} from "@tabler/icons-react";
import { AnimatePresence, motion } from "motion/react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { AppErrorDetail } from "@/error/report";
import { summarizeCourseware } from "@/logic/courseware/statistics";
import {
  cloneCourses,
  collectPageIds,
  countPagesForTarget,
  pageIdsForTarget,
  resolveActiveCourseId,
} from "@/logic/courseware/tree";
import { accountKeyOf } from "@/schema/domain/config";
import type { ModelCourse } from "@/schema/domain/course";
import { findSite } from "@/schema/domain/site";
import { selectActiveUser, useConfigStore } from "@/state/configStore";
import { useRunStore } from "@/state/runStore";
import { pruneCourseware } from "@/usecases/pruneCourseware";
import { AccountDrawer } from "@/ui/account/AccountDrawer";
import { AboutModal } from "@/ui/app/AboutModal";
import { usePorts } from "@/ui/app/ports";
import { navigate, useRoute } from "@/ui/app/routes";
import { useDocumentRunTitle } from "@/ui/app/useDocumentRunTitle";
import { Avatar } from "@/ui/common/Avatar";
import { CommandPalette } from "@/ui/common/CommandPalette";
import { ConfirmDialog } from "@/ui/common/Dialog";
import { ErrorOverlay } from "@/ui/common/ErrorOverlay";
import { useToast } from "@/ui/common/toast";
import { useWakeLock } from "@/ui/common/wakeLock";
import { ImportInspector } from "@/ui/library/ImportInspector";
import { ImportMainPane } from "@/ui/library/ImportMainPane";
import { useCourseImport } from "@/ui/library/useCourseImport";
import { RunConsole } from "@/ui/run/RunConsole";
import { useRunControl } from "@/ui/run/useRunControl";
import { CourseSidebar } from "@/ui/workspace/CourseSidebar";
import { CoursewarePane } from "@/ui/workspace/CoursewarePane";

export interface AppShellProps {
  onAddAccount?: () => void;
}

const MOBILE_BREAKPOINT_QUERY = "(max-width: 1024px)";

const subscribeMobileViewport = (onChange: () => void): (() => void) => {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia(MOBILE_BREAKPOINT_QUERY);
  mql.addEventListener("change", onChange);
  return () => {
    mql.removeEventListener("change", onChange);
  };
};

const getMobileViewportSnapshot = (): boolean =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(MOBILE_BREAKPOINT_QUERY).matches
    : false;

const useIsMobileViewport = (): boolean =>
  useSyncExternalStore(
    subscribeMobileViewport,
    getMobileViewportSnapshot,
    () => false,
  );

/** 唯一三栏主工作空间外壳: 课程视图与导入视图原生共享同一三栏物理骨架、顶栏基线与移动端停靠范式 */
export function AppShell({ onAddAccount }: AppShellProps) {
  const { configure } = useRoute();
  const activeUser = useConfigStore(selectActiveUser);
  const customSites = useConfigStore((state) => state.config.custom_sites);
  const replaceCourseware = useConfigStore((state) => state.replaceCourseware);
  const removeCourseware = useConfigStore((state) => state.removeCourseware);
  const restoreCoursewareSnapshot = useConfigStore(
    (state) => state.restoreCoursewareSnapshot,
  );

  const phase = useRunStore((state) => state.phase);
  const progress = useRunStore((state) => state.progress);
  const backgrounded = useRunStore((state) => state.backgrounded);
  const setBackgrounded = useRunStore((state) => state.setBackgrounded);
  const selectedPageIds = useRunStore((state) => state.selectedPageIds);
  const targetPageIds = useRunStore((state) => state.targetPageIds);
  const selectAllPages = useRunStore((state) => state.selectAllPages);
  const clearSelectedPages = useRunStore((state) => state.clearSelectedPages);
  const forgetPageIds = useRunStore((state) => state.forgetPageIds);

  const ports = usePorts();
  const toast = useToast();
  const { preparing, start } = useRunControl();
  const isMobileViewport = useIsMobileViewport();
  const mountedRef = useRef(true);

  const [requestedCourseId, setRequestedCourseId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<"courses" | "import">(() =>
    configure || (activeUser?.courses.length ?? 0) === 0 ? "import" : "courses",
  );
  const [accountOpen, setAccountOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [rawSettingsValid, setRawSettingsValid] = useState(true);

  const [pruneOpen, setPruneOpen] = useState(false);
  const [pruning, setPruning] = useState(false);
  const [pruneError, setPruneError] = useState<AppErrorDetail | null>(null);
  const [pendingDeleteCourse, setPendingDeleteCourse] = useState<ModelCourse | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  if (activeUser === null) {
    throw new Error("主工作空间需要活跃账号");
  }

  const accountKey = accountKeyOf(activeUser.site, activeUser.username);
  const courses = activeUser.courses;
  const activeCourseId = resolveActiveCourseId(courses, requestedCourseId);
  const activeCourse =
    activeCourseId === null
      ? null
      : courses.find((c) => c.course_id === activeCourseId) ?? null;

  const site = useMemo(
    () => findSite(activeUser.site, customSites),
    [activeUser.site, customSites],
  );
  const runBusy = phase === "running" || phase === "stopping";
  const importActive =
    !runBusy &&
    site !== null &&
    (courses.length === 0 || viewMode === "import" || configure);
  const showInspector = importActive || courses.length > 0 || phase !== "idle";

  const handleFinishImport = useCallback((): void => {
    setRequestedCourseId(null);
    setViewMode("courses");
    setMobileInspectorOpen(false);
    if (configure) {
      navigate("dashboard");
    }
  }, [configure]);

  const handleStartSync = useCallback((): void => {
    setViewMode("import");
  }, []);

  const importController = useCourseImport({
    active: importActive,
    accountKey,
    site,
    token: activeUser.token,
    onStartSync: handleStartSync,
    onFinishToWorkspace: handleFinishImport,
  });

  const importBusy = importController.configuring;
  const displayName =
    activeUser.name !== "" ? activeUser.name : activeUser.username;
  const actionBusy = runBusy || importBusy || pruning;
  const sidebarLocked = actionBusy;
  useWakeLock(runBusy, "run");

  // 参数面板未挂载时按持久化配置视为有效，避免残留未提交草稿的校验失败阻止启动按钮
  const settingsValid =
    importActive || (isMobileViewport && !mobileInspectorOpen)
      ? true
      : rawSettingsValid;

  const globalSummary = useMemo(() => summarizeCourseware(courses), [courses]);
  const activeScopeSummary = useMemo(
    () =>
      summarizeCourseware(activeCourse !== null ? [activeCourse] : courses),
    [activeCourse, courses],
  );
  const liveScopeIds = targetPageIds.size > 0 ? targetPageIds : selectedPageIds;
  const liveSummary = useMemo(
    () => summarizeCourseware(courses, liveScopeIds),
    [courses, liveScopeIds],
  );
  const incompleteIds = useMemo(() => collectPageIds(courses, true), [courses]);

  const livePercent =
    liveSummary.pageCount === 0
      ? globalSummary.percent
      : Math.round((liveSummary.completedPages / liveSummary.pageCount) * 100);

  useDocumentRunTitle(
    phase,
    livePercent,
    importActive ? "导入课件" : activeCourse?.course_name ?? null,
  );

  // 全局 Cmd/Ctrl + K 呼出命令面板
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // 监测运行期间切入后台
  useEffect(() => {
    if (!runBusy) return undefined;
    const handleVisibility = (): void => {
      if (document.visibilityState === "hidden") {
        setBackgrounded(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [runBusy, setBackgrounded]);

  const selectImportView = useCallback((): void => {
    if (runBusy || pruning) return;
    if (site === null) {
      toast.push({ title: "站点配置缺失", tone: "error" });
      return;
    }
    setMobileNavOpen(false);
    setViewMode("import");
  }, [runBusy, pruning, site, toast]);

  const selectCourseView = useCallback(
    (courseId: number | null): void => {
      if (importBusy || pruning) return;
      setRequestedCourseId(courseId);
      setViewMode("courses");
      setMobileNavOpen(false);
      if (configure) {
        navigate("dashboard");
      }
    },
    [importBusy, pruning, configure],
  );

  const handlePrune = async (): Promise<void> => {
    if (pruning || runBusy || importBusy) return;
    if (site === null) {
      toast.push({ title: "站点配置缺失", tone: "error" });
      return;
    }
    const startedAccountKey = accountKey;
    setPruning(true);
    try {
      const outcome = await pruneCourseware(
        ports.prune,
        site,
        activeUser.token,
        cloneCourses(courses),
      );
      if (
        !mountedRef.current ||
        useConfigStore.getState().config.active_user !== startedAccountKey
      ) {
        return;
      }
      if (outcome.failedSections === 0) {
        const written = replaceCourseware(outcome.courses, startedAccountKey);
        setPruneOpen(false);
        if (!written) {
          toast.push({ title: "同步结果没有写入，请刷新页面后重试", tone: "error" });
          return;
        }
        toast.push({ title: "已同步最新学习状态", tone: "success" });
        return;
      }
      if (outcome.failedSections < outcome.totalSections) {
        const written = replaceCourseware(outcome.courses, startedAccountKey);
        setPruneOpen(false);
        if (!written) {
          toast.push({ title: "同步结果没有写入，请刷新页面后重试", tone: "error" });
          return;
        }
        toast.push({
          title: `已同步 ${outcome.totalSections - outcome.failedSections} 个节，${outcome.failedSections} 个节失败`,
          tone: "warning",
        });
        return;
      }
      if (outcome.firstFailure !== null) {
        setPruneError(outcome.firstFailure);
      }
      setPruneOpen(false);
      toast.push({ title: "同步没有完成，全部小节请求失败", tone: "error" });
    } finally {
      if (mountedRef.current) {
        setPruning(false);
      }
    }
  };

  const handleConfirmDeleteCourse = (): void => {
    if (pendingDeleteCourse === null || sidebarLocked) return;
    const deletedCourse = pendingDeleteCourse;
    const deletedAccountKey = accountKey;
    const snapshot = cloneCourses(courses);
    const prevSelected = new Set(selectedPageIds);
    const prevRequestedId = requestedCourseId;
    const target = { kind: "course" as const, courseId: deletedCourse.course_id };
    const affectedIds = pageIdsForTarget(courses, target);
    if (!removeCourseware(target, deletedAccountKey)) {
      toast.push({ title: "移除没有写入，请刷新页面后重试", tone: "error" });
      return;
    }
    const versionAfterDelete = useConfigStore.getState().coursewareVersion;
    forgetPageIds(affectedIds);
    if (requestedCourseId === deletedCourse.course_id) {
      setRequestedCourseId(null);
    }
    toast.push({
      title: `已移除课程「${deletedCourse.course_name}」`,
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
            setRequestedCourseId(prevRequestedId);
            setViewMode("courses");
            toast.push({ title: "已恢复移除的课程", tone: "success" });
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
    setPendingDeleteCourse(null);
  };

  const handleQuickStart = (): void => {
    if (actionBusy || preparing || !settingsValid) return;
    if (selectedPageIds.size > 0) {
      void start();
      return;
    }
    if (incompleteIds.length > 0) {
      void start(new Set(incompleteIds));
    }
  };

  const renderSidebar = (scope: string) => (
    <CourseSidebar
      courses={courses}
      activeCourseId={activeCourseId}
      importActive={importActive}
      activeUser={activeUser}
      site={site}
      runBusy={runBusy}
      importBusy={importBusy || pruning}
      layoutScope={scope}
      onSelectCourse={selectCourseView}
      onSelectImport={selectImportView}
      onDeleteCourse={(course) => {
        setPendingDeleteCourse(course);
      }}
      onOpenCommand={() => {
        setMobileNavOpen(false);
        setCommandOpen(true);
      }}
      onOpenAccount={() => {
        setMobileNavOpen(false);
        setAccountOpen(true);
      }}
      onOpenAbout={() => {
        setMobileNavOpen(false);
        setAboutOpen(true);
      }}
    />
  );

  const mobileBarTitle = importActive
    ? "导入课件"
    : activeCourse?.course_name ?? "全部课件";

  const showMobileCourseDock = !importActive && courses.length > 0;
  const showMobileImportDock =
    importActive &&
    importController.mode === "pick" &&
    importController.selectedCourseIds.size > 0;

  return (
    <div className="uc-shell">
      {/* 移动端统一顶栏 (桌面端隐藏): 左合并菜单与当前标题，右侧嵌入进度与账号入口 */}
      <header className="uc-mobile-bar">
        <button
          type="button"
          className="uc-mobile-bar__nav"
          aria-label="打开课程与导航菜单"
          onClick={() => {
            setMobileNavOpen(true);
          }}
        >
          <IconMenu2 size={18} className="uc-mobile-bar__nav-icon" />
          <strong>{mobileBarTitle}</strong>
        </button>

        <div className="uc-mobile-bar__right">
          {!importActive && courses.length > 0 && (
            <div
              className="uc-mobile-bar__progress"
              aria-label={`已完成 ${activeScopeSummary.percent}%`}
            >
              <span className="uc-mobile-bar__track" aria-hidden="true">
                <span
                  className={activeScopeSummary.percent === 100 ? "is-done" : ""}
                  style={{ width: `${activeScopeSummary.percent}%` }}
                />
              </span>
              <span className="uc-mobile-bar__pct uc-mono">
                {activeScopeSummary.percent}%
              </span>
              <span className="uc-mobile-bar__counts uc-mono">
                {activeScopeSummary.completedPages}/{activeScopeSummary.pageCount}
              </span>
            </div>
          )}

          {importActive &&
            importController.mode === "pick" &&
            importController.courses !== null && (
              <span className="uc-mobile-bar__stat uc-mono">
                {importController.courses.length} 门
              </span>
            )}

          {importActive && importController.mode === "sync" && (
            <span className="uc-mobile-bar__stat uc-mono">
              {importController.syncPercent}%
            </span>
          )}

          <button
            type="button"
            className="uc-mobile-bar__avatar"
            aria-label="账号管理"
            onClick={() => {
              setAccountOpen(true);
            }}
          >
            <Avatar name={displayName} url={activeUser.headimage} size={30} />
          </button>
        </div>
      </header>

      {/* 后台运行警示条 */}
      <AnimatePresence initial={false}>
        {backgrounded && runBusy && (
          <motion.div
            className="uc-bg-warning"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            <div className="uc-bg-warning__inner">
              <IconAlertTriangle size={15} />
              <span>页面切入后台时浏览器会节流计时，返回前台后自动继续。</span>
              <button
                type="button"
                aria-label="关闭提示"
                onClick={() => {
                  setBackgrounded(false);
                }}
              >
                <IconX size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 桌面端统一三栏物理骨架: 切换课程与导入视图时三栏分割线纹丝不动 */}
      <div className={`uc-workspace ${showInspector ? "" : "is-empty"}`}>
        <div className="uc-workspace__sidebar">{renderSidebar("desktop")}</div>

        <div className="uc-workspace__main">
          {importActive ? (
            <ImportMainPane controller={importController} />
          ) : (
            <CoursewarePane
              courses={courses}
              activeCourseId={activeCourseId}
              runBusy={runBusy}
              pruning={pruning}
              onRequestPrune={() => {
                setPruneOpen(true);
              }}
            />
          )}
        </div>

        {showInspector && (
          <div className="uc-workspace__inspector">
            {importActive ? (
              <ImportInspector controller={importController} />
            ) : !isMobileViewport ? (
              <RunConsole onSettingsValidityChange={setRawSettingsValid} />
            ) : null}
          </div>
        )}
      </div>

      {/* 移动端底部常驻停靠条: 课件执行停靠条 */}
      {showMobileCourseDock && (
        <div className={`uc-mobile-dock ${runBusy ? "is-live" : ""}`}>
          {runBusy ? (
            <button
              type="button"
              className="uc-mobile-dock__live-btn"
              onClick={() => {
                setMobileInspectorOpen(true);
              }}
            >
              <span className="uc-mobile-dock__dot" />
              <div className="uc-mobile-dock__live-text">
                <strong>{progress.sectionName || "正在推进学习…"}</strong>
                <span className="uc-mono">
                  已完成 {liveSummary.completedPages}/{liveSummary.pageCount} 页
                </span>
              </div>
              <span className="uc-mobile-dock__pct uc-mono">{livePercent}%</span>
              <span className="uc-mobile-dock__open-tag">详情</span>
            </button>
          ) : (
            <div className="uc-mobile-dock__idle">
              <button
                type="button"
                className="uc-mobile-dock__params-btn"
                onClick={() => {
                  setMobileInspectorOpen(true);
                }}
              >
                <IconAdjustmentsHorizontal size={17} />
                <span>运行参数</span>
              </button>
              <button
                type="button"
                className="uc-btn uc-btn--primary uc-btn--md uc-mobile-dock__start"
                disabled={
                  preparing ||
                  actionBusy ||
                  !settingsValid ||
                  (selectedPageIds.size === 0 && incompleteIds.length === 0)
                }
                onClick={() => {
                  if (!settingsValid || actionBusy || preparing) return;
                  handleQuickStart();
                  setMobileInspectorOpen(true);
                }}
              >
                <IconPlayerPlay size={14} fill="currentColor" stroke={0} />
                <span>
                  {selectedPageIds.size > 0
                    ? `开始学习 (${selectedPageIds.size})`
                    : `选待刷并开始 (${incompleteIds.length})`}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* 移动端底部操作条: 勾选课程后自然浮现，教材在课程卡内原地勾选，不弹空抽屉 */}
      {showMobileImportDock && (
        <div className="uc-mobile-dock">
          <div className="uc-mobile-dock__import-bar">
            <div className="uc-mobile-dock__import-meta">
              <strong className="uc-mono">
                {importController.selectedCourseIds.size} 门课 ·{" "}
                {importController.selectedTextbookCount} 本教材
              </strong>
              <button
                type="button"
                className="uc-text-link"
                onClick={importController.clearSelectedCourses}
              >
                清空
              </button>
            </div>
            <button
              type="button"
              className="uc-btn uc-btn--primary uc-btn--md uc-mobile-dock__start uc-launch-btn"
              disabled={
                importController.selectedTextbookCount === 0 ||
                importController.coursesLoading ||
                importController.anyTextbookLoading
              }
              onClick={() => {
                void importController.startConfigure();
              }}
            >
              <span>
                {importController.anyTextbookLoading
                  ? "载入教材中…"
                  : `开始同步 (${importController.selectedTextbookCount})`}
              </span>
              {!importController.anyTextbookLoading &&
                importController.selectedTextbookCount > 0 && (
                  <IconArrowRight size={15} />
                )}
            </button>
          </div>
        </div>
      )}

      {/* 移动端左栏课程导航抽屉 */}
      <Dialog.Root open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="uc-backdrop uc-backdrop--drawer" />
          <Dialog.Popup className="uc-left-drawer">
            <Dialog.Title className="uc-sr-only">课程目录与账号导航</Dialog.Title>
            {renderSidebar("drawer")}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {/* 移动端底部执行控制抽屉 */}
      <Dialog.Root
        open={isMobileViewport && mobileInspectorOpen && !importActive}
        onOpenChange={setMobileInspectorOpen}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="uc-backdrop uc-backdrop--drawer" />
          <Dialog.Popup className="uc-bottom-sheet">
            <div className="uc-bottom-sheet__handle-row">
              <span className="uc-bottom-sheet__handle" aria-hidden="true" />
            </div>
            <Dialog.Title className="uc-sr-only">执行控制面板</Dialog.Title>
            <div className="uc-bottom-sheet__content">
              {isMobileViewport && mobileInspectorOpen && !importActive && (
                <RunConsole
                  onSettingsValidityChange={setRawSettingsValid}
                  onCloseSheet={() => {
                    setMobileInspectorOpen(false);
                  }}
                />
              )}
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {/* 全局命令面板 (Ctrl/Cmd + K) */}
      <CommandPalette
        open={commandOpen}
        onClose={() => {
          setCommandOpen(false);
        }}
        courses={courses}
        activeCourseId={importActive ? null : activeCourseId}
        runBusy={runBusy}
        actionBusy={actionBusy}
        settingsValid={settingsValid}
        hasRemaining={incompleteIds.length > 0}
        hasSelection={selectedPageIds.size > 0}
        onSelectCourse={selectCourseView}
        onOpenWizard={selectImportView}
        onSyncStatus={() => {
          setPruneOpen(true);
        }}
        onSelectIncomplete={() => {
          selectAllPages(incompleteIds);
        }}
        onClearSelection={clearSelectedPages}
        onStartRun={handleQuickStart}
        onStopRun={() => {
          useRunStore.getState().requestStop();
        }}
        onOpenAccount={() => {
          setAccountOpen(true);
        }}
      />

      <AccountDrawer
        open={accountOpen}
        onClose={() => {
          setAccountOpen(false);
        }}
        onAddAccount={() => {
          setAccountOpen(false);
          onAddAccount?.();
        }}
        runBusy={sidebarLocked}
      />

      <AboutModal
        open={aboutOpen}
        onClose={() => {
          setAboutOpen(false);
        }}
      />

      <ConfirmDialog
        open={pruneOpen}
        onClose={() => {
          setPruneOpen(false);
        }}
        onConfirm={() => {
          void handlePrune();
        }}
        title="同步学习状态"
        busy={pruning}
        confirmText="开始同步"
      >
        重新向 优学院 平台查询全部小节的学习记录，刷新本地课件完成状态与进度。
      </ConfirmDialog>

      <ConfirmDialog
        open={pendingDeleteCourse !== null}
        onClose={() => {
          setPendingDeleteCourse(null);
        }}
        onConfirm={handleConfirmDeleteCourse}
        title="移除整门课程？"
        danger
        confirmText="确认移除"
      >
        {pendingDeleteCourse !== null
          ? `「${pendingDeleteCourse.course_name}」及下属 ${countPagesForTarget(courses, {
              kind: "course",
              courseId: pendingDeleteCourse.course_id,
            })} 个页面将从本地移除（移除后 5 秒内可撤销，也可随时重新导入）。`
          : ""}
      </ConfirmDialog>

      <ErrorOverlay
        report={pruneError ?? importController.drawerError}
        headline={
          pruneError !== null ? "同步学习状态失败" : "课件接口请求诊断详情"
        }
        onClose={() => {
          if (pruneError !== null) {
            setPruneError(null);
          } else {
            importController.setDrawerError(null);
          }
        }}
      />
    </div>
  );
}
