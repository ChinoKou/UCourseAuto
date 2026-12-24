import {
  IconBrandGithub,
  IconChevronRight,
  IconCommand,
  IconFolder,
  IconInfoCircle,
  IconLibraryPlus,
  IconSearch,
  IconTrash,
} from "@tabler/icons-react";
import { motion } from "motion/react";
import { useState } from "react";

import { summarizeCourseware } from "@/logic/courseware/statistics";
import type { ModelCourse } from "@/schema/domain/course";
import type { UserConfig } from "@/schema/domain/config";
import type { Site } from "@/schema/domain/site";
import { Avatar } from "@/ui/common/Avatar";
import { Brand } from "@/ui/common/Logo";
import { ThemeSegmented } from "@/ui/theme/ThemeToggle";

export interface CourseSidebarProps {
  courses: ReadonlyArray<ModelCourse>;
  activeCourseId: number | null;
  importActive: boolean;
  activeUser: UserConfig;
  site: Site | null;
  runBusy: boolean;
  importBusy: boolean;
  layoutScope?: string;
  onSelectCourse: (courseId: number | null) => void;
  onSelectImport: () => void;
  onDeleteCourse: (course: ModelCourse) => void;
  onOpenCommand: () => void;
  onOpenAccount: () => void;
  onOpenAbout: () => void;
}

const REPOSITORY_URL = "https://github.com/ChinoKou/UCourseAuto";

const courseProgressOf = (course: ModelCourse) => {
  const pages = course.textbooks.flatMap((tb) =>
    tb.chapters.flatMap((ch) => ch.sections.flatMap((sec) => sec.pages)),
  );
  const total = pages.length;
  const completed = pages.filter((p) => p.is_complete).length;
  return {
    total,
    completed,
    remaining: total - completed,
    percent: total === 0 ? 0 : Math.round((completed / total) * 100),
  };
};

/** 左侧全局导航栏: 统一承载课件视图与唯一导入视图入口，桌面常驻 248px，窄屏放入抽屉 */
export function CourseSidebar({
  courses,
  activeCourseId,
  importActive,
  activeUser,
  site,
  runBusy,
  importBusy,
  layoutScope = "desktop",
  onSelectCourse,
  onSelectImport,
  onDeleteCourse,
  onOpenCommand,
  onOpenAccount,
  onOpenAbout,
}: CourseSidebarProps) {
  const summary = summarizeCourseware(courses);
  const displayName =
    activeUser.name !== "" ? activeUser.name : activeUser.username;
  const navLocked = importBusy;
  const deleteLocked = runBusy || importBusy;
  const [managing, setManaging] = useState(false);
  const isManaging = managing && courses.length > 0 && !deleteLocked;

  return (
    <aside className="uc-sidebar" aria-label="课程导航">
      <div className="uc-sidebar__top">
        <Brand />
      </div>

      {/* 快捷命令搜索入口 */}
      <div className="uc-sidebar__search">
        <button
          type="button"
          className="uc-sidebar__cmd-btn"
          onClick={onOpenCommand}
        >
          <IconSearch size={14} />
          <span>搜索或执行命令…</span>
          <kbd className="uc-kbd">
            <IconCommand size={11} />K
          </kbd>
        </button>
      </div>

      {/* 一级视图导航: 全局唯一导入视图入口位于课件范围之上 */}
      <nav className="uc-sidebar__nav" aria-label="工作区视图与课程列表">
        <div className="uc-sidebar__import-group">
          <button
            type="button"
            className={`uc-sidebar__import-item ${importActive ? "is-active" : ""}`}
            disabled={runBusy || site === null}
            onClick={onSelectImport}
          >
            {importActive && (
              <motion.span
                layoutId={`uc-sidebar-active-${layoutScope}`}
                className="uc-course-item__active-bg"
                transition={{ type: "spring", stiffness: 460, damping: 36 }}
              />
            )}
            <span className="uc-sidebar__import-inner">
              <IconLibraryPlus size={16} stroke={1.85} />
              <span className="uc-sidebar__import-label">导入课件</span>
              {importBusy && <span className="uc-sidebar__import-badge">同步中</span>}
            </span>
          </button>
        </div>

        <div className="uc-sidebar__section-head">
          <span className="uc-sidebar__section-title">
            <span>课件范围</span>
            <em className="uc-mono">{courses.length} 门</em>
          </span>
          {courses.length > 0 && !deleteLocked && (
            <button
              type="button"
              className={`uc-sidebar__manage-btn ${isManaging ? "is-active" : ""}`}
              onClick={() => {
                setManaging((prev) => !prev);
              }}
            >
              {isManaging ? "完成" : "管理"}
            </button>
          )}
        </div>

        {courses.length === 0 ? (
          <div className="uc-sidebar__empty-note">
            <span>本地暂无课程</span>
            <p>在导入课件中勾选课程并同步，课程目录会自动出现在这里。</p>
          </div>
        ) : (
          <>
            <button
              type="button"
              className={`uc-course-item ${
                !importActive && activeCourseId === null ? "is-active" : ""
              }`}
              disabled={navLocked}
              onClick={() => {
                onSelectCourse(null);
              }}
            >
              {!importActive && activeCourseId === null && (
                <motion.span
                  layoutId={`uc-sidebar-active-${layoutScope}`}
                  className="uc-course-item__active-bg"
                  transition={{ type: "spring", stiffness: 460, damping: 36 }}
                />
              )}
              <div className="uc-course-item__content">
                <div className="uc-course-item__top">
                  <span className="uc-course-item__name">
                    <IconFolder size={14} />
                    <span>全部课件</span>
                  </span>
                  <span className="uc-course-item__pct uc-mono">
                    {summary.percent}%
                  </span>
                </div>
                <div className="uc-course-item__meta">
                  <span>
                    {summary.courseCount} 门课 · {summary.pageCount} 页
                  </span>
                  {summary.remainingPages > 0 && (
                    <span className="uc-course-item__rem uc-mono">
                      剩 {summary.remainingPages}
                    </span>
                  )}
                </div>
                <div className="uc-course-item__bar">
                  <span
                    className={summary.percent === 100 ? "is-done" : ""}
                    style={{ width: `${summary.percent}%` }}
                  />
                </div>
              </div>
            </button>

            <div className="uc-sidebar__list">
              {courses.map((course) => {
                const stats = courseProgressOf(course);
                const active = !importActive && activeCourseId === course.course_id;
                return (
                  <div
                    key={course.course_id}
                    className={`uc-course-item-wrap ${active ? "is-active" : ""} ${
                      isManaging ? "is-managing" : ""
                    }`}
                  >
                    <button
                      type="button"
                      className={`uc-course-item ${active ? "is-active" : ""}`}
                      disabled={navLocked}
                      onClick={() => {
                        onSelectCourse(course.course_id);
                      }}
                    >
                      {active && (
                        <motion.span
                          layoutId={`uc-sidebar-active-${layoutScope}`}
                          className="uc-course-item__active-bg"
                          transition={{ type: "spring", stiffness: 460, damping: 36 }}
                        />
                      )}
                      <div className="uc-course-item__content">
                        <div className="uc-course-item__top">
                          <span
                            className="uc-course-item__name"
                            title={course.course_name}
                          >
                            <span>{course.course_name}</span>
                          </span>
                          <span className="uc-course-item__pct uc-mono">
                            {stats.percent}%
                          </span>
                        </div>
                        <div className="uc-course-item__meta">
                          <span>
                            {course.textbooks.length} 本教材
                            {course.teacher_name ? ` · ${course.teacher_name}` : ""}
                          </span>
                          {stats.remaining > 0 ? (
                            <span className="uc-course-item__rem uc-mono">
                              剩 {stats.remaining}
                            </span>
                          ) : (
                            <span className="uc-course-item__done">已完成</span>
                          )}
                        </div>
                        <div className="uc-course-item__bar">
                          <span
                            className={stats.percent === 100 ? "is-done" : ""}
                            style={{ width: `${stats.percent}%` }}
                          />
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="uc-course-item__del"
                      aria-label={`移除课程 ${course.course_name}`}
                      title="从本地移除课程"
                      disabled={deleteLocked}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                      }}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        onDeleteCourse(course);
                      }}
                    >
                      <IconTrash size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </nav>

      {/* 底部账号与工具条 */}
      <footer className="uc-sidebar__foot">
        <button
          type="button"
          className="uc-sidebar__account"
          onClick={onOpenAccount}
        >
          <Avatar name={displayName} url={activeUser.headimage} size={32} />
          <span className="uc-sidebar__account-text">
            <strong>{displayName}</strong>
            <span>{site?.name ?? "站点已移除"}</span>
          </span>
          <IconChevronRight size={15} className="uc-sidebar__account-arrow" />
        </button>

        <div className="uc-sidebar__utils">
          <ThemeSegmented layoutScope={`sidebar-${layoutScope}`} />
          <div className="uc-sidebar__links">
            <button
              type="button"
              className="uc-icon-btn uc-icon-btn--sm"
              aria-label="关于与快捷键"
              title="关于与快捷键"
              onClick={onOpenAbout}
            >
              <IconInfoCircle size={16} />
            </button>
            <a
              href={REPOSITORY_URL}
              target="_blank"
              rel="noreferrer"
              className="uc-icon-btn uc-icon-btn--sm"
              aria-label="GitHub 仓库"
              title="GitHub 仓库"
            >
              <IconBrandGithub size={16} />
            </a>
          </div>
        </div>
      </footer>
    </aside>
  );
}
