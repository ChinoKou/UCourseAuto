import {
  IconBrandGithub,
  IconCommand,
  IconExternalLink,
  IconLock,
  IconServer,
} from "@tabler/icons-react";

import { BUILTIN_SITES, siteHost } from "@/schema/domain/site";
import { Button } from "@/ui/common/Button";
import { Modal } from "@/ui/common/Dialog";
import { LogoMark } from "@/ui/common/Logo";

export interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

const REPOSITORY_URL = "https://github.com/ChinoKou/UCourseAuto";

/** 关于与快捷键指引弹层: 收纳项目说明、支持站点与开源入口 */
export function AboutModal({ open, onClose }: AboutModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="关于 UCourseAuto"
      description="纯静态浏览器端 优学院 平台课件自动化学习工作台。"
      footer={
        <>
          <a
            href={REPOSITORY_URL}
            target="_blank"
            rel="noreferrer"
            className="uc-btn uc-btn--secondary uc-btn--sm"
          >
            <IconBrandGithub size={15} />
            <span>GitHub 仓库</span>
            <IconExternalLink size={13} />
          </a>
          <Button variant="primary" size="sm" onClick={onClose}>
            知道了
          </Button>
        </>
      }
    >
      <div className="uc-about">
        <div className="uc-about__hero">
          <LogoMark size={38} />
          <div>
            <strong>浏览器直连 · 零中转服务端</strong>
            <p>
              全部登录与学习记录请求由当前浏览器直接发送至 优学院 平台，账号与课件配置仅存放在本机 localStorage 中。
            </p>
          </div>
        </div>

        <section className="uc-about__block">
          <h4>
            <IconServer size={14} />
            <span>内置支持站点</span>
          </h4>
          <ul className="uc-about__sites">
            {BUILTIN_SITES.map((site) => (
              <li key={site.ref}>
                <span>{site.name}</span>
                <code className="uc-mono">{siteHost(site)}</code>
              </li>
            ))}
          </ul>
        </section>

        <section className="uc-about__block">
          <h4>
            <IconCommand size={14} />
            <span>常用快捷键</span>
          </h4>
          <ul className="uc-about__keys">
            <li>
              <span>打开全局命令面板</span>
              <kbd className="uc-kbd">Ctrl / ⌘ + K</kbd>
            </li>
            <li>
              <span>关闭当前弹窗或面板</span>
              <kbd className="uc-kbd">Esc</kbd>
            </li>
          </ul>
        </section>

        <div className="uc-about__notice">
          <IconLock size={14} />
          <span>
            使用自动化工具存在平台风控可能，请结合课程实际要求谨慎设置冷却与时长参数。
          </span>
        </div>
      </div>
    </Modal>
  );
}
