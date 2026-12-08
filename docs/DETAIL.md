# 哲学社会科学研究工作台

五个研究空间共用一个项目边界：知识库、理论、质性、定量、仿真。项目、来源、证据、编码、理论主张、运行记录与产物按稳定 ID 关联，所有工具都是真实执行并返回可核对结果。

## 功能

| 工具 | 作用 | 真实计算 |
|---|---|---|
| `ssw_project` | 创建、列出、读取、清除项目 | 项目目录与元数据落盘，版本号递增 |
| `ssw_source` | 导入来源、读取原文 | SHA-256 内容哈希、原文副本、重复导入去重 |
| `ssw_evidence` | 登记证据 | 必须带定位字符串，证据 ID 由来源+定位+摘录派生 |
| `ssw_wiki` | 编译、检索、审计 Wiki | 由来源与证据确定性生成 Markdown，断链进审计 |
| `ssw_theory` | 登记理论、追加命题、比较矩阵 | 维度对齐、缺口分析，缺证据显式标出 |
| `ssw_code` | 编码手册、分段、自动编码、审核、统计 | 字符偏移定位、词表匹配、覆盖率与一致性 |
| `ssw_quant` | 数据诊断、OLS、Logit | Householder QR 最小二乘、IRLS、t/F 分布 p 值、VIF、杠杆值、Cook 距离 |
| `ssw_sim` | Schelling 模型与参数扫描 | 固定种子随机数、时间序列、状态快照 |
| `ssw_run` | 运行台账 | 方法、输入哈希、参数、种子、环境、产物 |
| `ssw_export` | 导出报告与清单 | Markdown 报告 + JSON 清单 |
| `ssw_status` | 环境与能力状态 | 如实报告已接入引擎与未安装的外部依赖 |

## 使用

1. `ssw_project` 建项目，拿到 `project_id`。
2. `ssw_source` 导入访谈转写、文献文本或数据说明，记下来源 ID 与哈希。
3. `ssw_evidence` 按页码/段落/字符区间登记证据。
4. 知识库：`ssw_wiki` 先 `compile`，再 `search` 或 `audit`。
5. 理论：`ssw_theory` 依次 `add_theory`、`add_proposition`、`compare`。
6. 质性：`ssw_code` 设手册 → 分段 → 自动编码 → 逐条 `review` → 统计。
7. 定量：`ssw_quant` 传 CSV 文本与列名，`ols`/`logit` 返回系数表与诊断，并写出可复现脚本。
8. 仿真：`ssw_sim` 跑 Schelling 或参数扫描，固定 `seed` 保证复现。
9. `ssw_export` 收口成报告与清单。

## 限制

- 只解析 UTF-8 文本。PDF、DOCX 二进制需要先转换，插件不内置文档解析。
- 自动编码是词表匹配，结果是 `auto` 状态，必须人工 `review` 才能计入结论。
- 未接入外部 R、Mesa 等引擎，面板数据、IV、SEM、ABM 之外的仿真标记为未安装。
- 统计结果不做因果识别审查；`checks` 只报告共线与常量列，识别假设需研究者自行论证。
