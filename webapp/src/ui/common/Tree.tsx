import {
  IconAlertTriangle,
  IconBook2,
  IconBooks,
  IconChevronRight,
  IconFileText,
  IconFolder,
  IconListDetails,
  IconLoader2,
  IconPlayerPause,
} from "@tabler/icons-react";
import type { CSSProperties, ReactNode } from "react";

/** 课件树层级: 决定默认图标与字重阶梯 */
export type TreeTone = "course" | "textbook" | "chapter" | "section" | "page";

/** 树节点状态 */
export type TreeState =
  | "done"
  | "path"
  | "active"
  | "current"
  | "paused"
  | "pending"
  | "error"
  | "skipped";

export interface TreeRowProps {
  depth: number;
  tone: TreeTone;
  title: string;
  meta?: string;
  state?: TreeState;
  errorHint?: string;
  percent?: number;
  expanded?: boolean;
  justCompleted?: boolean;
  onToggle?: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  icon?: ReactNode;
}

const iconOf = (tone: TreeTone, state?: TreeState): ReactNode => {
  if (state === "error") {
    return <IconAlertTriangle size={14} />;
  }
  if (state === "paused") {
    return <IconPlayerPause size={13} />;
  }
  if (state === "active") {
    return <IconLoader2 size={14} className="uc-spin" />;
  }
  switch (tone) {
    case "course":
      return <IconBooks size={15} stroke={1.8} />;
    case "textbook":
      return <IconBook2 size={15} stroke={1.8} />;
    case "chapter":
      return <IconFolder size={15} stroke={1.8} />;
    case "section":
      return <IconListDetails size={14} stroke={1.8} />;
    case "page":
      return <IconFileText size={14} stroke={1.8} />;
  }
};

/** 课件树行组件: 统一用于主工作区与配置向导监控树 */
export function TreeRow({
  depth,
  tone,
  title,
  meta,
  state = "pending",
  errorHint,
  expanded = false,
  justCompleted = false,
  onToggle,
  leading,
  trailing,
  icon,
}: TreeRowProps) {
  const style = { "--depth": String(depth) } as CSSProperties;
  const content = (
    <>
      {onToggle !== undefined && (
        <span className="uc-tree__toggle" aria-hidden="true">
          <IconChevronRight size={14} />
        </span>
      )}
      <span className="uc-tree__icon">{icon ?? iconOf(tone, state)}</span>
      <span className="uc-tree__body">
        <span className="uc-tree__title" title={title}>
          {title}
        </span>
        {meta !== undefined && meta !== "" && (
          <span className="uc-tree__meta">{meta}</span>
        )}
        {errorHint !== undefined && errorHint !== "" && (
          <span className="uc-tree__error-hint">{errorHint}</span>
        )}
      </span>
    </>
  );

  return (
    <div
      className={`uc-tree__row is-${state} tone-${tone} ${
        depth > 0 ? "is-nested" : ""
      } ${justCompleted ? "is-just-done" : ""}`}
      style={style}
    >
      {leading !== undefined && <span className="uc-tree__lead">{leading}</span>}
      {onToggle === undefined ? (
        <div className="uc-tree__main">{content}</div>
      ) : (
        <button
          type="button"
          className="uc-tree__main"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          {content}
        </button>
      )}
      {trailing !== undefined && <span className="uc-tree__tail">{trailing}</span>}
    </div>
  );
}
