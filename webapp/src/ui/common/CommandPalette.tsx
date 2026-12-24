import { Dialog } from "@base-ui/react/dialog";
import {
  IconBook,
  IconCheck,
  IconCommand,
  IconDeviceDesktop,
  IconFolder,
  IconMoon,
  IconPlayerPlay,
  IconPlayerStop,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSun,
  IconUser,
  IconX,
} from "@tabler/icons-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

import type { ModelCourse } from "@/schema/domain/course";
import { useTheme } from "@/ui/theme/theme";

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  courses: ReadonlyArray<ModelCourse>;
  activeCourseId: number | null;
  runBusy: boolean;
  actionBusy: boolean;
  settingsValid: boolean;
  hasRemaining: boolean;
  hasSelection: boolean;
  onSelectCourse: (courseId: number | null) => void;
  onOpenWizard: () => void;
  onSyncStatus: () => void;
  onSelectIncomplete: () => void;
  onClearSelection: () => void;
  onStartRun: () => void;
  onStopRun: () => void;
  onOpenAccount: () => void;
}

interface CommandItem {
  id: string;
  group: "动作" | "课程" | "外观";
  label: string;
  hint?: string;
  keywords: string;
  icon: ReactNode;
  disabled?: boolean;
  run: () => void;
}

/** 全局命令面板 (Ctrl/Cmd + K): 搜课程、切外观、触发高频动作 */
export function CommandPalette({
  open,
  onClose,
  courses,
  activeCourseId,
  runBusy,
  actionBusy,
  settingsValid,
  hasRemaining,
  hasSelection,
  onSelectCourse,
  onOpenWizard,
  onSyncStatus,
  onSelectIncomplete,
  onClearSelection,
  onStartRun,
  onStopRun,
  onOpenAccount,
}: CommandPaletteProps) {
  const theme = useTheme();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const navLocked = actionBusy && !runBusy;

  const items = useMemo((): CommandItem[] => {
    const list: CommandItem[] = [
      {
        id: "act-add",
        group: "动作",
        label: "导入课件",
        hint: "切换至导入视图挑选课程与教材",
        keywords: "add course import 导入 同步 新增",
        icon: <IconPlus size={15} />,
        disabled: actionBusy,
        run: onOpenWizard,
      },
      {
        id: "act-sync",
        group: "动作",
        label: "同步学习状态",
        hint: "从平台拉取最新小节完成记录",
        keywords: "sync refresh prune 刷新 同步",
        icon: <IconRefresh size={15} />,
        disabled: actionBusy || courses.length === 0,
        run: onSyncStatus,
      },
      runBusy
        ? {
            id: "act-stop",
            group: "动作",
            label: "安全停止刷课",
            hint: "在当前检查点后停止任务",
            keywords: "stop pause 停止 暂停",
            icon: <IconPlayerStop size={15} />,
            run: onStopRun,
          }
        : {
            id: "act-start",
            group: "动作",
            label: hasSelection ? "开始学习已选页面" : "选中待完成并开始学习",
            hint: settingsValid ? "启动自动学习任务" : "请先修正运行参数后再启动",
            keywords: "start run play 开始 启动 刷课",
            icon: <IconPlayerPlay size={15} />,
            disabled:
              actionBusy ||
              !settingsValid ||
              courses.length === 0 ||
              (!hasSelection && !hasRemaining),
            run: onStartRun,
          },
      {
        id: "act-pick-incomplete",
        group: "动作",
        label: "选中全部待完成页面",
        keywords: "select incomplete pending 待刷 未完成",
        icon: <IconCheck size={15} />,
        disabled: actionBusy || !hasRemaining,
        run: onSelectIncomplete,
      },
      {
        id: "act-clear",
        group: "动作",
        label: "清空当前页面勾选",
        keywords: "clear reset 清空 取消",
        icon: <IconX size={15} />,
        disabled: actionBusy || !hasSelection,
        run: onClearSelection,
      },
      {
        id: "act-account",
        group: "动作",
        label: "管理账号与站点",
        hint: "切换账号、修改凭据或退出登录",
        keywords: "account user login 账号 切换",
        icon: <IconUser size={15} />,
        disabled: actionBusy,
        run: onOpenAccount,
      },
      {
        id: "course-all",
        group: "课程",
        label: "查看全部课件",
        hint: activeCourseId === null ? "当前视图" : `${courses.length} 门课程`,
        keywords: "all courses 全部 课程",
        icon: <IconFolder size={15} />,
        disabled: navLocked,
        run: () => {
          onSelectCourse(null);
        },
      },
      ...courses.map((course) => ({
        id: `course-${course.course_id}`,
        group: "课程" as const,
        label: course.course_name,
        hint:
          activeCourseId === course.course_id
            ? "当前视图"
            : `${course.textbooks.length} 本教材`,
        keywords: `${course.course_name} ${course.teacher_name ?? ""} ${course.class_name ?? ""}`,
        icon: <IconBook size={15} />,
        disabled: navLocked,
        run: () => {
          onSelectCourse(course.course_id);
        },
      })),
      {
        id: "theme-light",
        group: "外观",
        label: "切换为浅色外观",
        hint: theme.preference === "light" ? "当前" : undefined,
        keywords: "light theme 浅色 亮色",
        icon: <IconSun size={15} />,
        run: () => {
          theme.setPreference("light");
        },
      },
      {
        id: "theme-dark",
        group: "外观",
        label: "切换为深色外观",
        hint: theme.preference === "dark" ? "当前" : undefined,
        keywords: "dark theme 深色 暗色",
        icon: <IconMoon size={15} />,
        run: () => {
          theme.setPreference("dark");
        },
      },
      {
        id: "theme-system",
        group: "外观",
        label: "外观跟随系统",
        hint: theme.preference === "system" ? "当前" : undefined,
        keywords: "system auto 系统 自动",
        icon: <IconDeviceDesktop size={15} />,
        run: () => {
          theme.setPreference("system");
        },
      },
    ];
    return list;
  }, [
    courses,
    activeCourseId,
    runBusy,
    actionBusy,
    navLocked,
    settingsValid,
    hasRemaining,
    hasSelection,
    onSelectCourse,
    onOpenWizard,
    onSyncStatus,
    onSelectIncomplete,
    onClearSelection,
    onStartRun,
    onStopRun,
    onOpenAccount,
    theme,
  ]);

  const filtered = useMemo(() => {
    const kw = query.trim().toLowerCase();
    const enabled = items.filter((item) => !item.disabled);
    if (kw === "") {
      return enabled;
    }
    return enabled.filter(
      (item) =>
        item.label.toLowerCase().includes(kw) ||
        item.keywords.toLowerCase().includes(kw) ||
        (item.hint?.toLowerCase().includes(kw) ?? false),
    );
  }, [items, query]);

  const clampedIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1));
  const activeOptionId =
    filtered[clampedIndex] !== undefined ? `${listId}-opt-${clampedIndex}` : undefined;

  useEffect(() => {
    if (!open || filtered.length === 0) {
      return;
    }
    optionRefs.current[clampedIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, clampedIndex, filtered.length]);

  const closeAndReset = (): void => {
    setQuery("");
    setActiveIndex(0);
    onClose();
  };

  const execute = (item: CommandItem): void => {
    closeAndReset();
    item.run();
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          closeAndReset();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="uc-backdrop" />
        <Dialog.Popup
          className="uc-cmd"
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) {
              return;
            }
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActiveIndex((cur) =>
                filtered.length === 0 ? 0 : (cur + 1) % filtered.length,
              );
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((cur) =>
                filtered.length === 0
                  ? 0
                  : (cur - 1 + filtered.length) % filtered.length,
              );
            } else if (event.key === "Enter") {
              if (event.target instanceof HTMLButtonElement) {
                return;
              }
              if (filtered[clampedIndex] !== undefined) {
                event.preventDefault();
                execute(filtered[clampedIndex]);
              }
            }
          }}
        >
          <Dialog.Title className="uc-sr-only">全局命令面板</Dialog.Title>
          <div className="uc-cmd__input-row">
            <IconSearch size={16} className="uc-cmd__search-icon" />
            <input
              type="text"
              className="uc-cmd__input"
              placeholder="搜索课程或输入操作命令…"
              value={query}
              role="combobox"
              aria-expanded={open}
              aria-autocomplete="list"
              aria-controls={listId}
              aria-activedescendant={activeOptionId}
              autoFocus
              onChange={(event) => {
                setQuery(event.currentTarget.value);
                setActiveIndex(0);
              }}
            />
            <kbd className="uc-kbd">Esc</kbd>
          </div>

          <div id={listId} className="uc-cmd__list" role="listbox">
            {filtered.length === 0 ? (
              <div className="uc-cmd__empty">没有找到匹配的课程或命令</div>
            ) : (
              filtered.map((item, idx) => {
                const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
                return (
                  <div key={item.id}>
                    {prevGroup !== item.group && (
                      <div className="uc-cmd__group">{item.group}</div>
                    )}
                    <button
                      ref={(element) => {
                        optionRefs.current[idx] = element;
                      }}
                      id={`${listId}-opt-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={idx === clampedIndex}
                      className={`uc-cmd__item ${idx === clampedIndex ? "is-active" : ""}`}
                      onMouseEnter={() => {
                        setActiveIndex(idx);
                      }}
                      onFocus={() => {
                        setActiveIndex(idx);
                      }}
                      onClick={() => {
                        execute(item);
                      }}
                    >
                      <span className="uc-cmd__item-icon">{item.icon}</span>
                      <span className="uc-cmd__item-label">{item.label}</span>
                      {item.hint !== undefined && (
                        <span className="uc-cmd__item-hint">{item.hint}</span>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <footer className="uc-cmd__foot">
            <span>
              <IconCommand size={12} /> 快捷导航
            </span>
            <span>↑↓ 选择 · Enter 执行</span>
          </footer>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
