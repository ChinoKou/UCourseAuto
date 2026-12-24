import {
  IconAlertTriangle,
  IconArrowRight,
  IconBook,
  IconBooks,
  IconCheck,
  IconCircleCheck,
  IconCopy,
  IconExternalLink,
  IconLoader2,
  IconMaximize,
  IconPlayerSkipForward,
  IconPlus,
  IconRefresh,
  IconShieldCheck,
  IconSparkles,
  IconX,
} from "@tabler/icons-react";
import { AnimatePresence, motion } from "motion/react";
import { useId } from "react";

import { buildIssueUrl, formatRawResponse } from "@/error/report";
import { AnimatedNumber } from "@/ui/common/AnimatedNumber";
import { Button } from "@/ui/common/Button";
import {
  causeLabelOf,
  formatErrorTime,
  statusSummaryOf,
  targetKindLabelOf,
} from "@/ui/common/errorPresentation";
import {
  SYNC_PHASE_LABELS,
  textbookKey,
  type CourseImportController,
} from "@/ui/library/useCourseImport";

export interface ImportInspectorProps {
  controller: CourseImportController;
  onCloseSheet?: () => void;
  compactHeader?: boolean;
}

/** 右栏原生导入观测与诊断面板: 与 RunConsole 严格共享三栏宽度、54px 顶栏、极光顶光与吸底流光启动区 */
export function ImportInspector({
  controller,
  onCloseSheet,
  compactHeader = false,
}: ImportInspectorProps) {
  const ringGradId = useId();
  const ringRadius = 31;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - controller.syncPercent / 100);

  const isPick = controller.mode === "pick";
  const isRunning = controller.mode === "sync" && controller.configuring;
  const isError =
    controller.mode === "sync" &&
    !controller.configuring &&
    controller.configError !== null;
  const isDone = controller.mode === "sync" && controller.syncDone;

  const hasSkippedDone = isDone && controller.metrics.skipped > 0;
  const toneClass = isError
    ? "is-error"
    : hasSkippedDone
      ? "is-warn"
      : isDone
        ? "is-done"
        : "";

  const heading = isPick
    ? "待导入教材"
    : isRunning
      ? "实时同步"
      : isError
        ? "同步诊断"
        : "同步结果";

  const pillTone =
    isError || hasSkippedDone
      ? "is-warning"
      : isRunning || isDone
        ? "is-live"
        : "";

  const pillText = isPick
    ? controller.anyTextbookLoading
      ? "加载教材中"
      : controller.selectedTextbookCount > 0
        ? `已选 ${controller.selectedTextbookCount} 本`
        : "未选择"
    : isRunning
      ? "同步中"
      : isError
        ? "已暂停"
        : controller.metrics.skipped > 0
          ? `跳过 ${controller.metrics.skipped} 项`
          : "已完成";

  const rawFormatted =
    controller.configError?.raw !== undefined && controller.configError.raw !== ""
      ? formatRawResponse(controller.configError.raw)
      : "";
  const copiedFull =
    controller.configError !== null &&
    controller.copiedFullId === controller.configError.id;

  return (
    <aside
      className={`uc-inspector uc-import-inspector ${toneClass}`}
      aria-label={heading}
    >
      <div className="uc-inspector__ambient" aria-hidden="true" />

      {!compactHeader && (
        <header className="uc-inspector__head">
          <div className="uc-inspector__title-group">
            <h2>{heading}</h2>
          </div>
          <div className="uc-inspector__head-right">
            <span className={`uc-status-pill ${pillTone}`}>
              <span className="uc-status-pill__dot" />
              {pillText}
            </span>
            {onCloseSheet !== undefined && (
              <button
                type="button"
                className="uc-icon-btn uc-icon-btn--sm"
                aria-label="关闭教材清单"
                onClick={onCloseSheet}
              >
                <IconX size={16} />
              </button>
            )}
          </div>
        </header>
      )}

      <div className="uc-inspector__body">
        <AnimatePresence mode="wait" initial={false}>
          {/* 阶段 A: 选课态右侧教材确认清单 */}
          {isPick && (
            <motion.div
              key="pick"
              className="uc-import-inspector__panel"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              {controller.selectedCoursesList.length === 0 ? (
                <div className="uc-import-guide">
                  <div className="uc-import-guide__emblem" aria-hidden="true">
                    <span className="uc-import-guide__orbit" />
                    <span className="uc-import-guide__core">
                      <IconBooks size={24} stroke={1.7} />
                    </span>
                  </div>
                  <strong>勾选需要同步的课程</strong>
                  <p>勾选课程后会即时载入下属教材目录并默认全选，可直接增减确认。</p>

                  <ol className="uc-import-guide__list">
                    <li>
                      <span className="uc-mono">01</span>
                      <div>
                        <strong>勾选课程与教材</strong>
                        <span>支持多门课程合并导入，已导入课程可增量刷新</span>
                      </div>
                    </li>
                    <li>
                      <span className="uc-mono">02</span>
                      <div>
                        <strong>补全答案与真实状态</strong>
                        <span>自动拉取章节结构、小节进度与随堂测验参考答案</span>
                      </div>
                    </li>
                    <li>
                      <span className="uc-mono">03</span>
                      <div>
                        <strong>自动进入学习就绪</strong>
                        <span>同步完毕自动勾选未完成页面，立即开启自动学习</span>
                      </div>
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="uc-textbook-groups">
                  {controller.selectedCoursesList.map((course) => {
                    const entry = controller.textbookCache[course.id];
                    const tbs = entry?.textbooks ?? [];
                    const allSelected =
                      tbs.length > 0 &&
                      tbs.every((tb) =>
                        controller.selectedTextbooks.has(
                          textbookKey(course.id, tb.courseId),
                        ),
                      );

                    return (
                      <section className="uc-textbook-group" key={course.id}>
                        <header className="uc-textbook-group__head">
                          <IconBook size={15} className="uc-textbook-group__icon" />
                          <h3 title={course.name}>{course.name}</h3>
                          {entry?.status === "ready" && tbs.length > 0 && (
                            <button
                              type="button"
                              className="uc-text-link"
                              onClick={() => {
                                controller.toggleCourseTextbooks(course.id, tbs);
                              }}
                            >
                              {allSelected ? "取消" : "全选"}
                            </button>
                          )}
                          <button
                            type="button"
                            className="uc-icon-btn uc-icon-btn--sm"
                            aria-label={`取消选择 ${course.name}`}
                            title="取消选择此课程"
                            onClick={() => {
                              controller.toggleCourse(course);
                            }}
                          >
                            <IconX size={13} />
                          </button>
                        </header>

                        {entry === undefined || entry.status === "loading" ? (
                          <div className="uc-textbook-group__state">
                            <IconLoader2 size={14} className="uc-spin" />
                            <span>正在获取该课程下的教材…</span>
                          </div>
                        ) : entry.status === "error" ? (
                          <div className="uc-textbook-group__state is-error">
                            <span>{entry.error?.message ?? "教材获取失败"}</span>
                            <div className="uc-textbook-group__err-ops">
                              {entry.error !== undefined && (
                                <button
                                  type="button"
                                  className="uc-text-link"
                                  onClick={() => {
                                    if (entry.error !== undefined) {
                                      controller.setDrawerError(entry.error);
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
                          <div className="uc-textbook-group__state">
                            这门课程暂无可用教材
                          </div>
                        ) : (
                          <div className="uc-textbook-group__list">
                            {tbs.map((tb) => {
                              const key = textbookKey(course.id, tb.courseId);
                              const checked = controller.selectedTextbooks.has(key);
                              const imported = controller.importedTextbookKeys.has(key);
                              return (
                                <label
                                  key={key}
                                  className={`uc-choice uc-choice--textbook ${
                                    checked ? "is-checked" : ""
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    className="uc-checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      controller.toggleTextbook(key);
                                    }}
                                  />
                                  <span className="uc-choice__body">
                                    <span className="uc-choice__title-row">
                                      <span className="uc-choice__title" title={tb.name}>
                                        {tb.name}
                                      </span>
                                      {imported && (
                                        <span className="uc-tag uc-tag--success">
                                          已导入
                                        </span>
                                      )}
                                    </span>
                                    <span className="uc-choice__meta">
                                      <span className="uc-mono">ID {tb.courseId}</span>
                                    </span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {/* 阶段 B1: 同步进行中 (双轨 SVG 进度环 + 跃动均衡器节点卡) */}
          {isRunning && (
            <motion.div
              key="running"
              className="uc-sync-live"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <div className="uc-live__hero">
                <div className="uc-live__hero-row">
                  <div className="uc-live__ring-box" aria-hidden="true">
                    <span className="uc-live__ring-radar" />
                    <svg
                      width={76}
                      height={76}
                      viewBox="0 0 76 76"
                      className="uc-live__ring-svg"
                    >
                      <defs>
                        <linearGradient
                          id={ringGradId}
                          x1="0%"
                          y1="0%"
                          x2="100%"
                          y2="100%"
                        >
                          <stop offset="0%" stopColor="var(--accent)" />
                          <stop offset="100%" stopColor="var(--info)" />
                        </linearGradient>
                      </defs>
                      <circle
                        cx={38}
                        cy={38}
                        r={ringRadius}
                        fill="none"
                        stroke="var(--surface-muted)"
                        strokeWidth={5}
                      />
                      <motion.circle
                        cx={38}
                        cy={38}
                        r={ringRadius}
                        fill="none"
                        stroke={`url(#${ringGradId})`}
                        strokeWidth={5}
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        initial={false}
                        animate={{ strokeDashoffset: ringOffset }}
                        transition={{ type: "spring", stiffness: 140, damping: 24 }}
                        transform="rotate(-90 38 38)"
                      />
                    </svg>
                    <div className="uc-live__ring-center uc-mono">
                      <AnimatedNumber value={controller.syncPercent} />
                      <small>%</small>
                    </div>
                  </div>

                  <div className="uc-live__hero-info">
                    <div className="uc-live__hero-top">
                      <strong className="uc-live__pages-big uc-mono">
                        {controller.metrics.pages}
                        <span> 页已解析</span>
                      </strong>
                      <span className="uc-live__wakelock">
                        <IconShieldCheck size={13} />
                        防休眠
                      </span>
                    </div>
                    <div className="uc-live__timers">
                      <div className="uc-live__timer">
                        <span>课程进度</span>
                        <strong className="uc-mono">
                          {controller.configProgress?.courseIndex ?? 0}/
                          {controller.configProgress?.courseTotal ??
                            controller.selectedGroups.length}
                        </strong>
                      </div>
                      <div className="uc-live__timer">
                        <span>教材进度</span>
                        <strong className="uc-mono">
                          {controller.configProgress?.textbookIndex ?? 0}/
                          {controller.configProgress?.textbookTotal ??
                            controller.metrics.textbooks}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="uc-live__track">
                  <span
                    className="uc-live__track-fill"
                    style={{
                      transform: `scaleX(${Math.max(0.04, controller.syncPercent / 100)})`,
                    }}
                  />
                </div>
              </div>

              <div className="uc-live__current">
                <div className="uc-live__current-head">
                  <span className="uc-live__eq" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="uc-live__crumb">
                    {controller.configProgress?.courseName || "准备同步课程…"}
                    {controller.configProgress?.textbookName
                      ? ` › ${controller.configProgress.textbookName}`
                      : ""}
                  </span>
                </div>
                <div className="uc-live__node">
                  <div className="uc-live__node-head">
                    <strong className="uc-live__section-name">
                      {controller.configProgress?.chapterName || "正在读取教材目录…"}
                    </strong>
                    {controller.configProgress !== null &&
                      controller.configProgress.chapterTotal > 0 && (
                        <span className="uc-tag uc-mono">
                          章 {controller.configProgress.chapterIndex}/
                          {controller.configProgress.chapterTotal}
                        </span>
                      )}
                  </div>
                  <div className="uc-live__page-line">
                    <span className="uc-live__page-title">
                      {controller.configProgress?.sectionName
                        ? controller.configProgress.sectionName
                        : controller.configProgress?.phase !== undefined
                          ? SYNC_PHASE_LABELS[controller.configProgress.phase]
                          : "正在同步目录、学习记录与随堂答案…"}
                    </span>
                  </div>
                </div>
              </div>

              <p className="uc-sync-live__hint">
                解析期间请保持当前标签页打开，如遇结构异常的章节会自动暂停并提供内联诊断与跳过操作。
              </p>
            </motion.div>
          )}

          {/* 阶段 B2: 报错受阻内联结构化诊断 */}
          {isError && controller.configError !== null && (
            <motion.div
              key={`err-${controller.configError.id}`}
              className="uc-sync-diag"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <div className="uc-sync-diag__banner" role="alert">
                <span className="uc-sync-diag__icon">
                  <IconAlertTriangle size={18} />
                </span>
                <div className="uc-sync-diag__heading">
                  <div className="uc-sync-diag__tags">
                    <span className="uc-badge uc-badge--danger">
                      {statusSummaryOf(controller.configError)}
                    </span>
                    {causeLabelOf(controller.configError.cause) !== null && (
                      <span className="uc-badge uc-badge--muted">
                        {causeLabelOf(controller.configError.cause)}
                      </span>
                    )}
                  </div>
                  <strong>
                    {controller.configError.targetName !== undefined
                      ? `${targetKindLabelOf(controller.configError.targetKind)}「${controller.configError.targetName}」同步受阻`
                      : controller.configError.title}
                  </strong>
                  <p>{controller.configError.message}</p>
                </div>
              </div>

              <div className="uc-sync-diag__meta-grid">
                <div className="uc-sync-diag__meta-item">
                  <span>请求接口</span>
                  <code title={controller.configError.endpoint}>
                    {controller.configError.endpoint ?? "未记录接口地址"}
                  </code>
                </div>
                <div className="uc-sync-diag__meta-row">
                  <div className="uc-sync-diag__meta-item">
                    <span>所属节点</span>
                    <strong title={controller.configError.targetName}>
                      {controller.configError.targetName ?? "未定位节点"}
                    </strong>
                  </div>
                  <div className="uc-sync-diag__meta-item">
                    <span>发生时间</span>
                    <strong className="uc-mono">
                      {formatErrorTime(controller.configError.time)}
                    </strong>
                  </div>
                </div>
              </div>

              <section className="uc-sync-diag__raw" aria-label="原始接口响应">
                <header className="uc-sync-diag__raw-head">
                  <div>
                    <span>原始响应</span>
                    {rawFormatted !== "" && (
                      <em className="uc-mono">{rawFormatted.length} 字符</em>
                    )}
                  </div>
                  <div className="uc-sync-diag__raw-ops">
                    <button
                      type="button"
                      className="uc-text-link uc-sync-diag__copy"
                      title="展开宽屏诊断抽屉"
                      onClick={() => {
                        if (controller.configError !== null) {
                          controller.setDrawerError(controller.configError);
                        }
                      }}
                    >
                      <IconMaximize size={13} />
                      <span>放大</span>
                    </button>
                    {rawFormatted !== "" && (
                      <button
                        type="button"
                        className="uc-text-link uc-sync-diag__copy"
                        onClick={() => {
                          void controller.handleCopyRaw(controller.configError?.raw ?? "");
                        }}
                      >
                        {controller.copiedRaw ? (
                          <>
                            <IconCheck size={13} stroke={2.5} />
                            <span>已复制</span>
                          </>
                        ) : (
                          <>
                            <IconCopy size={13} />
                            <span>复制</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </header>
                <pre className="uc-sync-diag__code">
                  {rawFormatted !== ""
                    ? rawFormatted
                    : "没有记录到原始接口响应文本。"}
                </pre>
              </section>

              <div className="uc-sync-diag__tools">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={
                    copiedFull ? (
                      <IconCheck size={14} stroke={2.5} />
                    ) : (
                      <IconCopy size={14} />
                    )
                  }
                  onClick={() => {
                    if (controller.configError !== null) {
                      void controller.handleCopyFullError(controller.configError);
                    }
                  }}
                >
                  {copiedFull ? "已复制日志" : "复制完整日志"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<IconExternalLink size={14} />}
                  onClick={() => {
                    if (controller.configError !== null) {
                      window.open(
                        buildIssueUrl(controller.configError),
                        "_blank",
                        "noopener,noreferrer",
                      );
                    }
                  }}
                >
                  创建 Issue
                </Button>
              </div>
              <p className="uc-sync-diag__privacy">
                创建 Issue 仅预填脱敏摘要，粘贴完整日志前请确认不含账号或凭据。
              </p>
            </motion.div>
          )}

          {/* 阶段 B3: 同步完成 (0 跳过展示短暂绿色完成反馈后自动切入工作台；有跳过项停留核对) */}
          {isDone && (
            <motion.div
              key="done"
              className="uc-sync-done"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
            >
              <div
                className={`uc-finish-banner ${
                  controller.metrics.skipped > 0 ? "is-warning" : "is-success"
                }`}
              >
                <span className="uc-finish-banner__icon">
                  <IconCircleCheck size={22} />
                </span>
                <div>
                  <strong>
                    {controller.autoEntering
                      ? "同步完成，正在进入课件工作台…"
                      : controller.metrics.pages === 0 && controller.metrics.skipped > 0
                        ? `本次选中的 ${controller.metrics.skipped} 项均已跳过`
                        : controller.metrics.skipped > 0
                          ? `已完成同步，跳过 ${controller.metrics.skipped} 项异常节点`
                          : "课件同步完成并已写入工作台"}
                  </strong>
                  <p>
                    {controller.autoEntering
                      ? "未完成页面已自动为你勾选就绪。"
                      : controller.metrics.pages === 0 && controller.metrics.skipped > 0
                        ? "所有受阻节点均已跳过，本次没有新页面写入工作台，可返回修改选课或稍后重试。"
                        : `已跳过 ${controller.metrics.skipped} 个异常节点，其余 ${controller.metrics.pages} 个页面已写入工作台并自动勾选。`}
                  </p>
                </div>
              </div>

              <div className="uc-sync-done__stats">
                <div>
                  <span>同步课程</span>
                  <strong className="uc-mono">{controller.metrics.courses}</strong>
                </div>
                <div>
                  <span>导入教材</span>
                  <strong className="uc-mono">{controller.metrics.textbooks}</strong>
                </div>
                <div>
                  <span>课件页面</span>
                  <strong className="uc-mono">{controller.metrics.pages}</strong>
                </div>
                <div>
                  <span>已跳过项</span>
                  <strong className="uc-mono">{controller.metrics.skipped}</strong>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 唯一吸底操作区: 与 RunConsole 高度、边距、流光主按钮保持一致 */}
      {(isPick || isError || (isDone && !controller.autoEntering)) && (
        <footer className="uc-inspector__foot">
          {isPick && (
            <>
              <Button
                variant="primary"
                size="lg"
                block
                className="uc-launch-btn"
                trailing={<IconArrowRight size={16} />}
                disabled={
                  controller.selectedTextbookCount === 0 ||
                  controller.coursesLoading ||
                  controller.anyTextbookLoading
                }
                onClick={() => {
                  onCloseSheet?.();
                  void controller.startConfigure();
                }}
              >
                <span className="uc-btn-text--full">
                  {controller.selectedTextbookCount > 0
                    ? `开始同步 · ${controller.selectedTextbookCount} 本教材`
                    : "勾选课程后开始同步"}
                </span>
                <span className="uc-btn-text--short">
                  {controller.selectedTextbookCount > 0
                    ? `开始同步 (${controller.selectedTextbookCount})`
                    : "选择课程"}
                </span>
              </Button>
              <div className="uc-inspector__foot-note">
                <IconSparkles size={13} />
                <span>增量合并至本地课件库，自动补全记录与随堂答案</span>
              </div>
            </>
          )}

          {isError && (
            <>
              {controller.skipTarget !== null && (
                <Button
                  variant="primary"
                  size="lg"
                  block
                  className="uc-launch-btn"
                  icon={<IconPlayerSkipForward size={16} />}
                  onClick={() => {
                    if (controller.skipTarget !== null) {
                      controller.handleSkipTarget(
                        controller.skipTarget.kind,
                        controller.skipTarget.id,
                      );
                    }
                  }}
                >
                  跳过此{targetKindLabelOf(controller.skipTarget.kind)}并继续
                </Button>
              )}
              <div className="uc-sync-inspector__foot-row">
                <Button
                  variant={controller.skipTarget === null ? "primary" : "secondary"}
                  size="md"
                  block
                  icon={<IconRefresh size={15} />}
                  onClick={() => {
                    void controller.startConfigure();
                  }}
                >
                  重新尝试
                </Button>
                <Button
                  variant="ghost"
                  size="md"
                  block
                  onClick={controller.backToPick}
                >
                  修改选课
                </Button>
              </div>
            </>
          )}

          {isDone && !controller.autoEntering && (
            <>
              {controller.metrics.pages > 0 ? (
                <>
                  <Button
                    variant="primary"
                    size="lg"
                    block
                    className="uc-launch-btn"
                    trailing={<IconArrowRight size={16} />}
                    onClick={controller.enterWorkspaceWithImported}
                  >
                    前往查看已导入课件
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    block
                    icon={<IconPlus size={14} />}
                    onClick={controller.backToPick}
                  >
                    继续导入其他课程
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="primary"
                    size="lg"
                    block
                    className="uc-launch-btn"
                    icon={<IconPlus size={15} />}
                    onClick={controller.backToPick}
                  >
                    返回修改选课
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    block
                    trailing={<IconArrowRight size={15} />}
                    onClick={controller.enterWorkspaceWithImported}
                  >
                    返回工作台
                  </Button>
                </>
              )}
            </>
          )}
        </footer>
      )}
    </aside>
  );
}
