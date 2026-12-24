# AGENTS.md

本文件收录 webapp 子项目的工程规范，与仓库根目录 AGENTS.md 的全局规则（语言规则、代码与文档约定、Git 约定、行为规则）同时有效。本文件中的相对路径均以本文件所在目录为准。

## 1. 项目概况与目录

webapp 是 UCourseAuto 的网页版子项目：纯静态网页（React 19 + TypeScript），托管于 Netlify 与 Cloudflare Pages，功能与 cli 子项目对等。所有对 优学院 平台的请求由用户浏览器直连发出，无任何服务端参与。

未登录访问呈现分屏欢迎登录界面，左侧展示流动极光舞台、产品特性与跨端动态演进的微缩工作台预览，右侧直接放置已保存账号列表与登录表单；已登录进入唯一三栏主工作空间，左侧导航栏、中央工作画布与右侧面板在课程视图与导入视图间共享固定三栏几何网格与 54px 顶栏基线：左侧导航栏将全局唯一的「导入课件」入口置于「课件范围」上方，并统一承载全部课件汇总、各门课程切换与触控端原位管理删除、`Ctrl/⌘ + K` 全局命令面板、账号入口与三态外观切换（本地尚无课程时自动激活「导入课件」视图）；中央课件工作区统一承载搜索、状态与类型筛选、单按钮文字折叠展开控件、四/五层课件树、单语义勾选与底部毛玻璃选区整理条（支持仅留待完成、取消选择与移除所选，全部级别的移除均支持 5 秒内版本校验撤销）；右侧执行控制面板集中承载唯一桌面端学习启动入口、任务队列构成与耗时预估、平铺运行参数（非线性刻度连续冷却滑块、三行时长表单、反刷课开关）、运行期实时双轨环形仪表盘与活动日志时间线，以及完成后异常小节复盘与一键重试失败项。切入「导入课件」视图后，中栏以自适应双列卡片网格呈现课程筛选与勾选，桌面端右栏以同构面板即时联动确认待导入教材并配吸底流光启动按钮；开始同步后中栏切换为全高实时解析进度树，右栏以同构双轨环形仪表盘观测进度并在报错暂停时就地展示结构化内联诊断（支持一键展开宽屏抽屉、跳过受阻项继续或重新尝试），零跳过完成时平滑切入「全部课件」视图，存在跳过项时停留展示结果汇总供核对。移动端切换为双行精简顶栏（顶部合并导航菜单、当前标题、范围进度与账号入口，次行按需展开搜索与筛选）、左侧导航抽屉、课程卡内原地展开教材勾选与底部常驻停靠条（课程态点击运行参数展开底部控制抽屉，同步态上下分屏并在横屏矮视口下自动滚动）。全局错误诊断统一以右侧抽屉呈现。支持浅色、深色与跟随系统三种外观。

- `index.html` — 入口页面、首屏主题脚本与零白屏静态首屏启动罩（React 挂载后无缝交接给 `BootScreen`）
- `src/main.tsx` — 挂载入口（字体、样式、装配根端口注入）
- `src/App.tsx` — 端口注入、主题、提示与全局动效降级的装配
- `src/styles/` — 样式按目录分组，`index.css` 只做导入：`tokens.css`（设计令牌）；`base/`（`reset`、`utilities`、`brand`、`feedback`）；`controls/`（`button`、`form`、`switch`、`badge`、`tree`）；`shell/`（`boot`、`workspace`）；`overlays/`（`dialog`、`toast`、`error-panel`、`command`）；`features/` 下按界面分组：`auth/`、`account/`、`server/`、`workspace/`（`courseware-pane`、`inspector`）、`library/`（`wizard`）
- `src/schema/protocol/` — 按接口划分的 zod 协议模型（登录、课程列表、教材列表、教材目录、章内容、学习记录、题目答案、当前用户、上报体）
- `src/schema/domain/` — 域模型（课件树、课程与教材、配置、进度与活动日志、站点）
- `src/schema/parse.ts` — 响应校验入口
- `src/net/` — fetch 封装（Authorization 注入、超时、重试）
- `src/crypto/` — sync 上报 DES 加解密，加密的唯一来源
- `src/apis/` — 优学院 平台接口封装（auth、course）与统一结果类型，只做请求与响应解析
- `src/logic/` — 纯函数规则：`courseware/`（树查找与删除、组装、统计、队列耗时估算）、`studyRecord/`（上报体构造、学习记录写回）
- `src/usecases/` — 业务动作：`ports.ts`、`signIn.ts`、`configureCourseware.ts`、`pruneCourseware.ts`、`runCourseware.ts`、`runTelemetry.ts`、`runLock.ts`
- `src/composition/` — 装配根，把平台接口与状态层绑定为端口
- `src/storage/` — localStorage 读写与迁移（键名与序列化集中于此）
- `src/state/` — zustand stores（configStore、runStore）
- `src/error/` — 错误与警告通道（结构化错误详情、提示事件、复制与 Issue 文本）
- `src/ui/` — 组件与视图：`app/`（启动、主工作空间外壳、hash 路由、标签页标题同步、关于弹窗、端口上下文）、`auth/`、`account/`、`workspace/`（左栏全局导航、中央统一课件树工作区）、`library/`（三栏导入状态机、选课与解析树主画布、右侧教材确认与同步诊断面板、同步进度树）、`run/`（右侧执行控制台、实时仪表盘与活动日志、平铺参数与非线性冷却映射、检测开关）、`common/`（基础控件、共用课件树、命令面板、弹层与错误面板）、`theme/`、`motion/`
- `tests/` — vitest 单元测试，业务动作的测试位于 `tests/usecases/`；`tests/fixtures/` 为协议响应样本与 cli 侧加密样本（个人字段已抹除）
- 导入规范：所有 import 经 `@/` 别名从子项目根开始（`import { xxx } from "@/apis/auth"`），同级模块之间同样如此
- 不入库：`node_modules/`、`dist/`

## 2. 分层与架构边界

依赖方向自上而下，`tests/architecture.test.ts` 扫描源码校验，违反时失败并给出行号。

| 来源 | 允许引用 |
| --- | --- |
| `ui/` | `usecases/`、`state/`、`logic/`、`schema/`、`error/`、`ui/` |
| `usecases/` | `apis/`、`logic/`、`schema/`、`error/`、`usecases/` |
| `composition/` | 全部内部模块 |
| `state/` | `logic/`、`storage/`、`schema/`、`error/`、`state/` |
| `apis/` | `net/`、`crypto/`、`schema/`、`apis/` |
| `logic/` | `schema/`、`logic/` |
| `storage/` | `schema/`、`error/`、`storage/` |
| `net/` | 无内部依赖 |
| `crypto/` | 无内部依赖 |
| `schema/` | 只允许 `schema/` |

1. `schema/` 只放 zod 模型与站点解析函数，被所有层引用，自身不导入 apis/logic/ui。
2. `apis/` 只做 HTTP 调用与响应解析，站点地址由调用方传入 `Site` 对象；重试与超时策略统一在 `net/`；失败以 `PlatformResult` 返回，不调用提示通道。
3. `logic/` 只放纯函数：课件树的查找与删除、目录与章内容组装、学习记录写回、上报体构造、统计与队列耗时估算。
4. `usecases/` 是配置、刷课、清理、登录四个业务阶段的编排点；平台调用、sleep、随机数、进度与活动日志上报、停止检查、反刷课分段全部经端口注入，不引用状态层。
5. `composition/browser.ts` 是唯一同时引用状态层与访问层的模块，其余模块不得引用装配根。
6. `ui/` 不直接调用 `apis/`，一律经 `state/` 或 `usecases/` 触发；课件树的遍历顺序即刷课顺序，容器一律用数组。
7. 协议加密只由 `crypto/` 提供；禁止臆造字段取值与防御分支。
8. 站点模型集中在 `schema/domain/site.ts`：内置站点为固定引用值，自定义站点为 `custom:${id}`；账号的 `site` 字段保存引用值，展示或调用前经 `findSite` / `resolveSite` 解析。
9. `custom_sites` 只经 configStore 的新增、修改、删除动作写入；被账号引用的站点禁止删除。配置版本为 1；缺失版本号或版本号异常按损坏配置处理。
10. 课件树的所有权：`logic/` 与 `usecases/` 就地改写入参，入参必须是调用方自己的副本（`structuredClone(store.courses)`）；写入状态层统一走 `replaceCourseware`，由它在赋值前复制。immer 会冻结写入状态的对象，直接把工作树交出去会让后续写回与清理向只读对象赋值。

## 3. 工具链（bun + 脚手架）

- 项目初始化经脚手架完成（仓库根执行 `bun create vite webapp --template react-ts`）；脚手架生成的配置文件（tsconfig 三件套、oxlint 配置、`.gitignore`、vite 配置）保留原样，仅追加必要项（`@/` 路径别名、`strict: true`、`test` / `typecheck` 脚本）。
- 全部依赖的安装、增删、升级一律经 `bun add` / `bun remove` / `bun update`，`package.json` 与 `bun.lock` 由 Bun 维护，禁止手工编辑依赖项、禁止绕开包管理器放置依赖。本节命令在本目录内执行。
- 界面依赖：`@base-ui/react`（对话框、下拉、开关等无障碍原语）、`motion`（过渡与入场）、`virtua`（长列表）、`@tabler/icons-react`、`@fontsource-variable/manrope`、`@fontsource/ibm-plex-mono`。禁止再引入第二套组件库。
- 质量门，四项全部通过才算完成：

  ```bash
  bun run lint        # oxlint（脚手架自带）
  bun run typecheck   # tsc -b
  bun run test        # vitest run
  bun run build       # tsc -b && vite build（脚手架脚本原样）
  ```

  禁止删除测试、断言或放宽 oxlint / tsconfig 配置换取通过。`tests/` 没有用例时 vitest 报告 "no test files found" 并以非零码退出，属于正常状态，不代表质量门失败。

## 4. 类型安全与逃逸口

1. TypeScript 为核心语言：全部源码为 `.ts` / `.tsx`，禁止新增 `.js` 源文件；`strict: true`。
2. 新增代码禁止 `any`、非空断言（`!`）与未参数化容器类型（裸 `Array`、裸对象字面量类型）；公开函数与 zod 模型的类型经 TypeScript 类型与 `z.infer` 推导表达，不手写第二份。
3. 类型问题修改设计解决，逃逸口仅允许 `// oxlint-disable-next-line <规则>: 中文理由` 形式的最小行内登记，禁止文件级关闭规则。

## 5. 界面与动效

1. 设计令牌全部定义在 `src/styles/tokens.css`；组件与页面样式引用 CSS 变量，禁止在 TSX 中直接写明颜色、字体与阴影。样式按上表的分组存放，新页面在 `src/styles/features/` 下建目录并在 `src/styles/index.css` 登记导入；删除组件时同步删除其样式。
2. 主题由 `ThemeProvider` 维护，`data-theme` 写在文档根元素；首屏主题由 `index.html` 的内联脚本在样式加载前设置，避免闪烁。主题设置键为 `ucourse_theme`，与配置存储分离。
3. 启动加载由 `index.html` 内联 `#uc-static-boot` 与 `AppRoot` 的 `BootScreen` 两段无闪烁衔接完成：`index.html` 在脚本与样式到达前即刻呈现品牌光环与进度动画，React 挂载后移交 `BootScreen` 持续展示字体资源载入与登录态结算阶段，全部就绪并经过短暂平稳过渡后以景深模糊淡出进入内容，保障境外静态托管站点加载过程全程可见且无白屏。
4. 复杂交互原语统一使用 `@base-ui/react` 的 Dialog、Select、Switch；按钮、输入、复选框使用原生语义。
5. `MotionConfig reducedMotion="user"` 挂在应用入口，CSS 动画同时受 `prefers-reduced-motion` 降级。
6. 长列表（课件树）一律经 `virtua` 渲染；主工作区与配置向导监控树共用 `src/ui/common/Tree.tsx` 的行结构。
7. 刷课没有独立运行页：开始、停止、实时进度、活动日志与反刷课分段都在工作空间的右侧执行控制面板内完成；执行流程由 `usecases/runCourseware.ts` 负责，界面不承载协议调用。
8. 课件树的编辑粒度覆盖课程、教材、章、节、页面五层：每层都有复选框，父级按后代页面数量呈现全选与半选；行尾删除按钮可以直接移除子树。
9. 错误与警告经 `src/error/report.ts` 上报，在全局提示条呈现；需要复制的失败（接口异常、配置中断、刷课中断）使用 `ErrorOverlay`，展示接口、状态、时间与原始响应并提供复制错误与创建 Issue 两个动作。
10. 站点选择由「下拉选择 + 管理按钮 + 站点弹层」组成；新增与编辑自定义站点必须填写名称、课程 API 地址、用户 API 地址，并给出地址预览与 http 地址提示。
11. 品牌图形只有一个来源 `public/favicon.svg`：站点图标、侧栏、登录页与启动画面都引用这个文件，网页内不得再内嵌另一份品牌 SVG。

## 6. 代码规范

1. 注释中文，术语与 identifier 保留英文；不要过度注释。
2. 禁止 try-catch 包裹 import；一个库如果需要，必须直接 import。
3. 界面状态一律订阅 store，禁止组件之间用事件文本或字符串匹配传递状态；业务阶段与活动事件经回调上报。
