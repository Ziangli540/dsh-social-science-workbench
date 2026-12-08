<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/banner-light.png">
    <img alt="哲学社会科学研究工作台" src="docs/assets/banner-light.png" width="100%">
  </picture>
</div>

<h1 align="center">哲学社会科学研究工作台</h1>

<p align="center">
  <sub>DeepSeek Harness 独立插件 Bundle　·　证据与计算引擎</sub>
</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-8C5B3C?style=flat-square"></a>
  <a href="package.json"><img alt="Node" src="https://img.shields.io/badge/node-%E2%89%A5%2020-66788B?style=flat-square"></a>
  <img alt="Bundle" src="https://img.shields.io/badge/DSH-plugin%20bundle-2B2A27?style=flat-square">
  <img alt="Tests" src="https://img.shields.io/badge/tests-13%20passing-8C5B3C?style=flat-square">
  <img alt="Tools" src="https://img.shields.io/badge/dsh%20tools-11-8C5B3C?style=flat-square">
  <img alt="Dependencies" src="https://img.shields.io/badge/runtime%20deps-0-66788B?style=flat-square">
</p>

<br>

<details open>
<summary><b>目录</b></summary>

<br>

<ul>
  <li><a href="#why">它解决什么问题</a></li>
  <li><a href="#features">能做什么</a></li>
  <li><a href="#install">安装</a></li>
  <li><a href="#quickstart">五分钟上手</a></li>
  <li><a href="#panel">界面面板</a></li>
  <li><a href="#data">数据与目录</a></li>
  <li><a href="#limits">边界</a></li>
  <li><a href="#develop">开发</a></li>
  <li><a href="#license">许可</a></li>
</ul>

</details>

---

<a id="why"></a>

## 它解决什么问题

社会科学研究的麻烦很少出在方法本身，出在方法之间的接缝。访谈原文在一个文件夹，编码结果在另一个，回归表格又在第三个；半年后要核对某句话出自哪一页，得把三个文件翻一遍。

这个工作台把五个空间压进一个项目目录。原文副本、证据定位、编码偏移、系数表、仿真种子、运行环境全部落在 `projects/<project_id>/` 下，用稳定 ID 互相指向。结论写出来那天，任何一句判断都能顺着 ID 回到原文的字符区间。

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/architecture-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/architecture-light.png">
    <img alt="架构：一个项目目录承载五个空间与一条证据链" src="docs/assets/architecture-light.png" width="100%">
  </picture>
  <br>
  <sub>五个空间共用一个目录，来源、证据、台账在同一处闭合</sub>
</div>

<a id="features"></a>

## 能做什么

| 工具 | 做什么 | 留下了什么 |
|:--|:--|:--|
| `ssw_project` | 建项目、列项目、读项目、清项目 | 项目目录与递增版本号 |
| `ssw_source` | 导入来源、读原文 | SHA-256 内容哈希、原文副本、重复导入去重 |
| `ssw_evidence` | 登记证据 | 定位字符串（`page:12`、`chars:1804-1962`）、派生证据 ID |
| `ssw_wiki` | 编译、检索、审计 Markdown Wiki | 确定性产出，断链进审计 |
| `ssw_theory` | 登记理论、追加命题、比较矩阵 | 维度对齐，缺口显式留空 |
| `ssw_code` | 编码手册、分段、自动编码、审核 | 字符偏移、覆盖率、一致性 |
| `ssw_quant` | CSV 诊断、OLS、Logit | 系数、标准误、p 值、VIF、杠杆值、Cook 距离、可复现脚本 |
| `ssw_sim` | Schelling 模型、参数扫描 | 时间序列、状态快照、固定种子 |
| `ssw_run` | 运行台账 | 方法、输入哈希、参数、种子、环境、产物路径 |
| `ssw_export` | 导出报告与清单 | Markdown 报告 + JSON 清单，含数据版本 |
| `ssw_status` | 环境与能力状态 | 如实报告已接入引擎与未安装依赖 |

计算在本进程内完成：最小二乘走 Householder QR，Logit 走 IRLS，p 值由 t、F 分布实算。没有外部服务，没有第三方依赖，也没有伪造的成功返回。

<a id="install"></a>

## 安装

前置：DeepSeek Harness，版本需支持插件 Bundle；本机 Node.js ≥ 20。**运行时零依赖**，不需要 `npm install`，不联网也能用。

```bash
# 下载：直接 Download ZIP 解压，或克隆
git clone https://github.com/Ziangli540/dsh-social-science-workbench.git
```

1. 打开 **Plugins → Add plugin**，选择仓库目录；或让 agent 调 `plugin_manager` 的 `install_bundle`，`target` 传该目录绝对路径。
2. 新开会话，看到 11 个 `ssw_*` 工具即为装好；面板在设置页的「研究工作台」里。
3. 第一次用先建项目：`ssw_project {"action": "create", "project_id": "demo"}`。

插件按 profile 生效。安装后重启一次 DSH，界面面板才会出现。

> **数据位置**　默认写入 `~/DSH-Workbenches/social-science-workbench`。要改，在插件行的配置里把 `dataRoot` 设成绝对路径。项目数据不在插件包内，升级插件不会碰研究资料。

<a id="quickstart"></a>

## 五分钟上手

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/workflow-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/workflow-light.png">
    <img alt="研究流程：建项目、导来源、标证据、做分析、收口" src="docs/assets/workflow-light.png" width="100%">
  </picture>
  <br>
  <sub>从一段原文到可核对的结果，每一步都留下能回查的凭据</sub>
</div>

<br>

1. `ssw_project`　`action: create`，拿到 `project_id`。
2. `ssw_source`　`action: import`，传 `text` 或 `file_path`，拿到 `source_id` 与 `file_hash`。
3. `ssw_evidence`　`action: add`，传 `locator` 与 `quote`，没有定位字符串会被拒。
4. `ssw_wiki`　`action: compile`，之后 `search` 或 `audit`。
5. `ssw_quant`　`action: ols`，传 CSV 与列名，拿系数表与诊断。

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/demo-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/demo-light.png">
    <img alt="工具调用与真实返回字段" src="docs/assets/demo-light.png" width="100%">
  </picture>
  <br>
  <sub>返回字段取自实际运行，只删去与本例无关的条目</sub>
</div>

研究方法怎么落到这些工具上，见 [docs/DETAIL.md](docs/DETAIL.md)。

<a id="panel"></a>

## 界面面板

重启后打开 **设置 → 研究工作台**。左栏五个空间，主区列表，右侧详情，顶部切换项目。面板读的是项目目录里的原始文件：选一条来源，右侧显示的就是 `sources/files/` 里的原文与真实哈希；编码页的覆盖率按 `codings.json` 逐条统计，分母是实际分段数。

面板只读。所有写入仍然走工具调用，保证每一次改动都留下运行记录。

<a id="data"></a>

## 数据与目录

项目目录就是全部数据，纯 UTF-8 的 JSON 与 Markdown。可以放进 Git，可以整目录打包，也可以换个机器接着做。

```text
projects/<project_id>/
├── project.json        项目元数据与版本号
├── sources.json        来源登记，含内容哈希
├── evidence.json       证据与定位
├── codebook.json       编码手册
├── segments.json       分段与字符偏移
├── codings.json        编码结果与审核状态
├── theories.json       理论与命题
├── sources/files/      原文副本，按哈希命名
├── wiki/               编译产出
├── artifacts/          报告与统计脚本
└── runs/               运行台账
```

> **别把真实研究数据提交到公开仓库。** 访谈转写、未刊文献、含个人信息的数据应当留在本地或私有仓库。`.gitignore` 已排除数据根目录，从别处导入来源时仍需自行留意。

<a id="limits"></a>

## 边界

| 限制 | 说明 |
|:--|:--|
| 只解析 UTF-8 文本 | PDF、DOCX 先转换：`pdftotext -layout in.pdf out.txt` 或 `pandoc in.docx -t plain -o out.txt` |
| 自动编码是词表匹配 | 结果状态为 `auto`，必须逐条 `review` 才计入统计与结论 |
| 外部引擎未接入 | R、Mesa、Docling 在 `ssw_status` 里标为 `not_installed`，对应方法不显示为可用 |
| 统计不做因果审查 | 只报共线、常量列等设计诊断，识别假设由研究者论证 |
| 未内置 | 面板数据、工具变量、SEM、多层模型 |

未接入的东西会明说未接入。这个插件不把不可用的能力包装成按钮。

<a id="develop"></a>

## 开发

```text
index.js            宿主入口，注册 11 个工具与面板数据接口
client.js           设置页面板（settings.section 插槽）
src/core.js         项目存储、原子写入、内容哈希、台账
src/stats.js        分布函数、最小二乘、OLS、Logit
src/dataset.js      CSV 解析、数据诊断、设计矩阵
src/coding.js       分段、词表编码、覆盖率与一致性
src/wiki.js         Wiki 编译、引用审计、全文检索
src/theory.js       理论登记、比较矩阵、缺口分析
src/abm.js          Schelling 与参数扫描
schemas/            项目与来源的 JSON Schema
tools/cli.mjs       本地调试命令行，不属于插件运行时
tests/              node:test 用例
docs/DEVELOPMENT.md 开发规范与阶段计划
```

测试不需要 DSH，任意 Node 20+ 环境：

```bash
npm test
```

本地调试命令行：

```bash
node tools/cli.mjs status --data-root ./tmp-data
node tools/cli.mjs project --action create --project_id demo --title "示范"
```

改动请附一条能复现问题的测试。统计相关改动尤其需要——系数和 p 值算错时，界面看起来和算对时一模一样。

<a id="license"></a>

## 许可

MIT，见 [LICENSE](LICENSE)。
