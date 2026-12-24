import {
  IconAlertTriangle,
  IconBook2,
  IconCheck,
  IconChevronDown,
  IconFilter,
  IconLoader2,
  IconRefresh,
  IconSearch,
  IconX,
} from "@tabler/icons-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/ui/common/Button";
import { ConfigTree } from "@/ui/library/ConfigTree";
import { ImportInspector } from "@/ui/library/ImportInspector";
import {
  collectExpandableSyncNodeIds,
  resolveDisplayedSyncCourses,
  textbookKey,
  type CourseImportController,
  type ImportCourseFilter,
} from "@/ui/library/useCourseImport";

export interface ImportMainPaneProps {
  controller: CourseImportController;
}

/** 中栏原生导入工作区: 与课件工作区严格同构的 54px 顶栏、筛选工具条、双列选课网格与实时解析树 */
export function ImportMainPane({ controller }: ImportMainPaneProps) {
  const [syncExpanded, setSyncExpanded] = useState<Set<string> | null>(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const mobileSearchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileSearchRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  const displayedSyncCourses = useMemo(
    () =>
      resolveDisplayedSyncCourses(
        controller.selectedGroups,
        controller.coursesSnapshot,
        controller.configuredCourses,
      ),
    [controller.selectedGroups, controller.coursesSnapshot, controller.configuredCourses],
  );

  const expandableSyncIds = useMemo(
    () => collectExpandableSyncNodeIds(displayedSyncCourses),
    [displayedSyncCourses],
  );

  const allSyncExpanded =
    expandableSyncIds.length > 0 &&
    syncExpanded !== null &&
    expandableSyncIds.every((id) => syncExpanded.has(id));

  const toggleSyncExpandAll = (): void => {
    if (allSyncExpanded) {
      setSyncExpanded(new Set());
    } else {
      setSyncExpanded(new Set(expandableSyncIds));
    }
  };

  const totalCoursesCount = controller.courses?.length ?? 0;

  if (controller.mode === "sync") {
    const syncHeading = controller.configuring
      ? "正在同步课件"
      : controller.configError !== null
        ? "同步已暂停"
        : "同步完成";

    return (
      <main className="uc-pane uc-import-main" aria-label="课件同步进度">
        <header className="uc-pane__head">
          <div className="uc-pane__title-area">
            <h1 className="uc-pane__title">{syncHeading}</h1>
            <span className="uc-import-head-stat uc-mono">
              {controller.metrics.courses} 门课 · {controller.metrics.textbooks} 本教材
              {controller.metrics.chapters > 0
                ? ` · ${controller.metrics.chapters} 章`
                : ""}
              {controller.metrics.pages > 0
                ? ` · ${controller.metrics.pages} 页`
                : ""}
            </span>
          </div>

      <div className="uc-pane__head-actions">
        <button
          type="button"
          className={`uc-fold-toggle ${allSyncExpanded ? "is-expanded" : ""}`}
          aria-expanded={allSyncExpanded}
          title={allSyncExpanded ? "收起全部层级" : "展开全部层级"}
          disabled={expandableSyncIds.length === 0}
          onClick={toggleSyncExpandAll}
        >
          <IconChevronDown size={14} className="uc-fold-toggle__icon" />
          <span>{allSyncExpanded ? "收起全部" : "展开全部"}</span>
        </button>
      </div>
        </header>

        <div className="uc-import-sync-stage">
          <div className="uc-import-sync-stage__tree">
            <ConfigTree
              groups={controller.selectedGroups}
              progress={controller.configProgress}
              coursesSnapshot={controller.coursesSnapshot}
              result={controller.configuredCourses}
              error={controller.configError}
              skippedChapterIds={controller.skippedChapterIds}
              skippedTextbookIds={controller.skippedTextbookIds}
              expandedOverride={syncExpanded}
              onUserExpandedChange={setSyncExpanded}
            />
          </div>

          {/* 移动端 <1024px 隐藏桌面右栏，在同步与诊断态于下方内联展示完整观测与诊断面板 */}
          <div className="uc-import-sync-stage__mobile-inspector">
            <ImportInspector controller={controller} compactHeader />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="uc-pane uc-import-main uc-import-main--pick" aria-label="选择课程导入">
      <header className="uc-pane__head">
        <div className="uc-pane__title-area">
          <h1 className="uc-pane__title">导入课件</h1>
          {!controller.coursesLoading && controller.courses !== null && (
            <span className="uc-import-head-stat uc-mono">
              共 {totalCoursesCount} 门课程
              {controller.selectedCourseIds.size > 0
                ? ` · 已选 ${controller.selectedCourseIds.size} 门`
                : ""}
            </span>
          )}
        </div>

        <div className="uc-pane__head-actions">
          <Button
            variant="secondary"
            size="sm"
            icon={<IconRefresh size={14} />}
            loading={controller.coursesLoading}
            onClick={controller.refreshCourses}
          >
            刷新课程
          </Button>
        </div>
      </header>

      {/* 移动端选课紧凑单行操作栏: 左刷新课程，右搜索与筛选按需弹出 */}
      <div className="uc-pane__mobile-actions">
        <Button
          variant="secondary"
          size="sm"
          icon={<IconRefresh size={14} />}
          loading={controller.coursesLoading}
          onClick={controller.refreshCourses}
        >
          刷新课程
        </Button>
        <div className="uc-pane__mobile-action-btns">
          <button
            type="button"
            className={`uc-pane__mobile-chip ${
              mobileSearchOpen || controller.courseQuery.trim() !== ""
                ? "is-active"
                : ""
            }`}
            aria-expanded={mobileSearchOpen}
            onClick={() => {
              setMobileSearchOpen((prev) => !prev);
            }}
          >
            <IconSearch size={14} />
            <span>搜索</span>
            {controller.courseQuery.trim() !== "" && (
              <i className="uc-pane__chip-dot" />
            )}
          </button>
          <button
            type="button"
            className={`uc-pane__mobile-chip ${
              mobileFilterOpen || controller.courseFilter !== "all"
                ? "is-active"
                : ""
            }`}
            aria-expanded={mobileFilterOpen}
            onClick={() => {
              setMobileFilterOpen((prev) => !prev);
            }}
          >
            <IconFilter size={14} />
            <span>筛选</span>
            {controller.courseFilter !== "all" && (
              <em className="uc-mono">1</em>
            )}
          </button>
        </div>
      </div>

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
                  placeholder="按课程名、教师或班级筛选…"
                  value={controller.courseQuery}
                  onChange={(event) => {
                    controller.setCourseQuery(event.currentTarget.value);
                  }}
                />
                {controller.courseQuery !== "" && (
                  <button
                    type="button"
                    aria-label="清空搜索"
                    onClick={() => {
                      controller.setCourseQuery("");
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
              <div className="uc-segmented" role="radiogroup" aria-label="导入状态筛选">
                {(
                  [
                    ["all", "全部"],
                    ["new", "未导入"],
                    ["imported", "已导入"],
                  ] as ReadonlyArray<readonly [ImportCourseFilter, string]>
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    role="radio"
                    aria-checked={controller.courseFilter === val}
                    className={controller.courseFilter === val ? "is-active" : ""}
                    onClick={() => {
                      controller.setCourseFilter(val);
                    }}
                  >
                    {controller.courseFilter === val && (
                      <motion.span
                        layoutId="uc-mobile-import-filter-pill"
                        className="uc-segmented__pill"
                        transition={{ type: "spring", stiffness: 520, damping: 36 }}
                      />
                    )}
                    <span className="uc-segmented__label">{label}</span>
                  </button>
                ))}
              </div>
              {controller.selectedCourseIds.size > 0 && (
                <div className="uc-pane__mobile-quick-row">
                  <button
                    type="button"
                    className="uc-pane__quick-pick"
                    onClick={controller.clearSelectedCourses}
                  >
                    清空已选 ({controller.selectedCourseIds.size})
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 桌面端与课件工作区同构的单行搜索与筛选工具条 */}
      <div className="uc-pane__toolbar uc-import-toolbar">
        <div className="uc-search uc-import-toolbar__search">
          <IconSearch size={15} />
          <input
            type="search"
            placeholder="按课程名、教师或班级筛选…"
            value={controller.courseQuery}
            onChange={(event) => {
              controller.setCourseQuery(event.currentTarget.value);
            }}
          />
          {controller.courseQuery !== "" && (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={() => {
                controller.setCourseQuery("");
              }}
            >
              <IconX size={13} />
            </button>
          )}
        </div>

        <div className="uc-segmented" role="radiogroup" aria-label="导入状态筛选">
          {(
            [
              ["all", "全部"],
              ["new", "未导入"],
              ["imported", "已导入"],
            ] as ReadonlyArray<readonly [ImportCourseFilter, string]>
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              role="radio"
              aria-checked={controller.courseFilter === val}
              className={controller.courseFilter === val ? "is-active" : ""}
              onClick={() => {
                controller.setCourseFilter(val);
              }}
            >
              {controller.courseFilter === val && (
                <motion.span
                  layoutId="uc-import-filter-pill"
                  className="uc-segmented__pill"
                  transition={{ type: "spring", stiffness: 520, damping: 36 }}
                />
              )}
              <span className="uc-segmented__label">{label}</span>
            </button>
          ))}
        </div>

        {controller.selectedCourseIds.size > 0 && (
          <div className="uc-import-toolbar__ops">
            <button
              type="button"
              className="uc-pane__quick-pick"
              onClick={controller.clearSelectedCourses}
            >
              清空已选 ({controller.selectedCourseIds.size})
            </button>
          </div>
        )}
      </div>

      {/* 课程双列自适应卡片画布 */}
      <div className="uc-import-canvas">
        {controller.coursesLoading && controller.courses === null ? (
          <div className="uc-import-grid" aria-label="正在获取课程列表">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div className="uc-course-card-skeleton" key={idx}>
                <span className="uc-skeleton uc-skeleton--box" />
                <div className="uc-course-card-skeleton__body">
                  <span className="uc-skeleton uc-skeleton--line" />
                  <span className="uc-skeleton uc-skeleton--short" />
                </div>
              </div>
            ))}
          </div>
        ) : controller.coursesError !== null ? (
          <div className="uc-import-feedback">
            <div className="uc-wizard-error">
              <div className="uc-wizard-error__header">
                <span className="uc-wizard-error__icon">
                  <IconAlertTriangle size={20} />
                </span>
                <div>
                  <strong className="uc-wizard-error__title">课程列表获取失败</strong>
                  <span className="uc-wizard-error__sub">
                    {controller.coursesError.message}
                  </span>
                </div>
              </div>
              <div className="uc-wizard-error__actions">
                <Button
                  variant="primary"
                  size="sm"
                  icon={<IconRefresh size={14} />}
                  onClick={controller.refreshCourses}
                >
                  重新拉取
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    if (controller.coursesError !== null) {
                      controller.setDrawerError(controller.coursesError);
                    }
                  }}
                >
                  查看诊断日志
                </Button>
              </div>
            </div>
          </div>
        ) : controller.filteredCourses.length === 0 ? (
          <div className="uc-pane__no-match">
            <IconBook2 size={26} />
            <strong>
              {totalCoursesCount === 0
                ? "当前账号下还没有课程"
                : "没有找到匹配的课程"}
            </strong>
            <p>
              {totalCoursesCount === 0
                ? "确认账号已加入班级或点击右上角刷新课程列表。"
                : "尝试更换搜索关键词或切换导入状态筛选条件。"}
            </p>
            {totalCoursesCount > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  controller.setCourseQuery("");
                  controller.setCourseFilter("all");
                }}
              >
                重置筛选
              </Button>
            )}
          </div>
        ) : (
          <div className="uc-import-grid">
            {controller.filteredCourses.map((course) => {
              const checked = controller.selectedCourseIds.has(course.id);
              const imported = controller.importedCourseIds.has(course.id);
              const tbEntry = controller.textbookCache[course.id];
              const pickedCount =
                tbEntry?.status === "ready"
                  ? tbEntry.textbooks.filter((tb) =>
                      controller.selectedTextbooks.has(
                        textbookKey(course.id, tb.courseId),
                      ),
                    ).length
                  : 0;

              const tbs = tbEntry?.textbooks ?? [];
              const allTbSelected =
                tbs.length > 0 &&
                tbs.every((tb) =>
                  controller.selectedTextbooks.has(
                    textbookKey(course.id, tb.courseId),
                  ),
                );

              return (
                <article
                  key={course.id}
                  className={`uc-course-card ${checked ? "is-checked" : ""}`}
                >
                  <label className="uc-course-card__main">
                    <input
                      type="checkbox"
                      className="uc-checkbox uc-course-card__check"
                      checked={checked}
                      onChange={() => {
                        controller.toggleCourse(course);
                      }}
                    />
                    <div className="uc-course-card__body">
                      <div className="uc-course-card__head">
                        <span className="uc-course-card__title" title={course.name}>
                          {course.name}
                        </span>
                        {imported && (
                          <span className="uc-tag uc-tag--success">已导入</span>
                        )}
                      </div>

                      <div className="uc-course-card__meta">
                        <span>
                          {course.teacherName !== "" ? course.teacherName : "未注明教师"}
                        </span>
                        {course.className !== "" && (
                          <>
                            <span className="uc-course-card__dot">·</span>
                            <span>{course.className}</span>
                          </>
                        )}
                      </div>

                      {checked && (
                        <div className="uc-course-card__foot">
                          {tbEntry === undefined || tbEntry.status === "loading" ? (
                            <span className="uc-course-card__pill">
                              <IconLoader2 size={12} className="uc-spin" />
                              加载教材中…
                            </span>
                          ) : tbEntry.status === "error" ? (
                            <span className="uc-course-card__pill is-error">
                              教材加载失败
                            </span>
                          ) : (
                            <span className="uc-course-card__pill is-ready">
                              <IconCheck size={12} stroke={2.5} />
                              已选 {pickedCount}/{tbs.length} 本教材
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </label>

                  {/* 移动端 (<=1024px) 勾选课程后原地展开教材清单，无需弹出二次抽屉 */}
                  <AnimatePresence initial={false}>
                    {checked && (
                      <motion.div
                        className="uc-course-card__mobile-tbs"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      >
                        <div className="uc-course-card__mobile-tbs-inner">
                          {tbEntry === undefined || tbEntry.status === "loading" ? (
                            <div className="uc-course-card__mobile-state">
                              <IconLoader2 size={13} className="uc-spin" />
                              <span>正在载入教材列表…</span>
                            </div>
                          ) : tbEntry.status === "error" ? (
                            <div className="uc-course-card__mobile-state is-error">
                              <span>{tbEntry.error?.message ?? "教材获取失败"}</span>
                              <div className="uc-textbook-group__err-ops">
                                {tbEntry.error !== undefined && (
                                  <button
                                    type="button"
                                    className="uc-text-link"
                                    onClick={() => {
                                      if (tbEntry.error !== undefined) {
                                        controller.setDrawerError(tbEntry.error);
                                      }
                                    }}
                                  >
                                    日志
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="uc-text-link"
                                  onClick={() => {
                                    void controller.loadTextbooksForCourse(course);
                                  }}
                                >
                                  重试
                                </button>
                              </div>
                            </div>
                          ) : tbs.length === 0 ? (
                            <div className="uc-course-card__mobile-state">
                              这门课程暂无可用教材
                            </div>
                          ) : (
                            <>
                              {tbs.length > 1 && (
                                <div className="uc-course-card__mobile-tbs-head">
                                  <span>选择教材 ({pickedCount}/{tbs.length})</span>
                                  <button
                                    type="button"
                                    className="uc-text-link"
                                    onClick={() => {
                                      controller.toggleCourseTextbooks(course.id, tbs);
                                    }}
                                  >
                                    {allTbSelected ? "取消全选" : "全选"}
                                  </button>
                                </div>
                              )}
                              <div className="uc-course-card__mobile-tb-list">
                                {tbs.map((tb) => {
                                  const key = textbookKey(course.id, tb.courseId);
                                  const tbChecked = controller.selectedTextbooks.has(key);
                                  const tbImported = controller.importedTextbookKeys.has(key);
                                  return (
                                    <label
                                      key={key}
                                      className={`uc-choice uc-choice--mobile-tb ${
                                        tbChecked ? "is-checked" : ""
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        className="uc-checkbox"
                                        checked={tbChecked}
                                        onChange={() => {
                                          controller.toggleTextbook(key);
                                        }}
                                      />
                                      <span className="uc-choice__body">
                                        <span className="uc-choice__title-row">
                                          <span className="uc-choice__title">{tb.name}</span>
                                          {tbImported && (
                                            <span className="uc-tag uc-tag--success">已导入</span>
                                          )}
                                        </span>
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
