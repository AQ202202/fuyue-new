# 一站式赴约小管家

当前这套项目已经具备可用的前后端闭环，并且接入了真实 AI 生成、场馆规则匹配和线上正式部署能力。

- `yueyue-client`：React 前端
- `yueyue-server`：Node / Express 后端

## 当前能力

- 首页场景选择
- 创建赴约计划表单
- AI 生成赴约手册
- 场馆规则预览与命中
- 赴约手册详情页
- 我的安排与分享页
- Railway 正式线上地址
- Postgres 数据持久化

## 本地启动

### 1. 启动后端

```bash
cd yueyue-server
npm install
copy .env.example .env
```

在 `.env` 中至少填写：

```env
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-5.4-mini
```

如果你本地也想接数据库，可以再补：

```env
DATABASE_URL=postgresql://username:password@host:5432/database
```

然后启动：

```bash
npm run dev
```

### 2. 启动前端

```bash
cd yueyue-client
npm install
npm run dev
```

### 3. 访问地址

- 前端：[http://localhost:5173](http://localhost:5173)
- 后端健康检查：[http://localhost:4000/api/health](http://localhost:4000/api/health)

## 线上地址

- 正式站点：[https://yueyue-web-production.up.railway.app](https://yueyue-web-production.up.railway.app)

## 当前存储模式

- 本地默认：内存存储
- 线上 Railway：Postgres 持久化存储

当 `DATABASE_URL` 存在时，服务会自动初始化数据库表并改用 Postgres。

## 下一步建议

1. 继续补追星助手专属模块，例如穿搭、物料、搭子、散场返程的细化页面
2. 接入你自己的品牌域名
3. 增加后台管理、反馈纠错和场馆规则维护能力

## 赴约手册 Agent（独立分支试用）

在本地后端或独立预览环境中配置以下变量，使用现有「生成赴约手册」或「重新生成」入口测试。

```env
BATTLE_BOOK_AGENT_ENABLED=true
OPENAI_API_KEY=your_openai_api_key
AGENT_MODEL=gpt-5.4-mini
```

`AGENT_MODEL` 可省略，默认沿用 `OPENAI_MODEL`。模型需支持 Chat Completions、工具调用与 JSON Schema 结构化输出。开关默认关闭。若使用独立预览并需要持久化，请给预览环境配置独立的 `DATABASE_URL`。`AMAP_WEB_KEY` 可选，缺失时路线工具会标注估算或提示补充信息。

### 工作流与记忆

LangChain.js 注册三项只读工具，分别查询场馆规则、规划去程和评估散场风险。LangGraph.js 根据模型生成的工具调用执行工具，把结构化结果交回模型。模型可以根据场馆未匹配、路线不可用或跨城赶车等情况调整下一步，也可以在信息足够时直接生成手册。每次最多规划四轮，每项工具最多执行一次。模型失败或输出无法通过原有手册 Schema 与时间线检查时，使用现有规则模板返回手册。

运行中用 LangGraph 检查点保存当前请求的消息、工具结果和规划轮数，检查点随请求释放。重新生成时只读取同一本手册的上次预算、出行偏好和工具状态。当前表单优先，历史工具状态只用于决定复查内容。手册沿用现有存储，配置 Postgres 后可跨重启读取。记忆以手册为单位，现有应用使用演示用户模型。

`GET /api/health` 返回 `battleBookAgentEnabled`。生成结果的 `item.agentTrace` 包含引擎、规划轮数、工具状态、是否使用记忆和耗时，可用来区分 Agent 结果与降级结果。

### 评测

```bash
cd yueyue-server
npm ci
npm test
npm run eval:agent
```

`npm test` 使用模拟模型，在真实 LangGraph 和本地 HTTP 接口中验证工具选择、根据结果再规划、重复调用限制、离线估算、记忆隔离范围、失败降级及生成／重生成／分享兼容性。`npm run eval:agent` 需要配置模型密钥，运行已知场馆、未知场馆和跨城路线故障三组用例，报告工具覆盖、五阶段时间线、记忆使用、降级和耗时。评测对路线使用固定结果，以便复现。地图实况与手册事实准确性需要单独验证。

面试演示可先用已有场馆和明确出发地生成手册，再演示跨城赶车案例。打开生成接口的 `agentTrace`，对照两次工具组合和状态。重新生成同一本手册后，可检查 `memoryUsed`、手册 ID 和分享链接。

设置 `BATTLE_BOOK_AGENT_ROLLOUT_PERCENT` 可在开启开关后按手册 ID 做灰度。取值为 0–100，省略时为 100，0 回到原流程。评测脚本会对同一批输入运行原流程与 Agent，`npm run metrics:agent < server.log` 可汇总各组的生成时延、失败、降级、工具调用和模型用量。完整设计见 [赴约小管家 Agent 验证方案](docs/agent-pilot.md)。

### 在浏览器里试用 Agent

先构建原网页，然后从后端启动 Agent。以下命令在仓库根目录运行，需要 Node.js 22 或更新版本。

```bash
npm --prefix yueyue-client ci
npm --prefix yueyue-client run build
cd yueyue-server
npm ci
npm run start:agent
```

启动前在 `yueyue-server/.env` 配置模型。使用 OpenAI 时提供自己的 `OPENAI_API_KEY`，可选设置 `AGENT_MODEL`。使用兼容的本地推理服务时，同时设置 `OPENAI_BASE_URL`、该服务的模型名称 `AGENT_MODEL` 和 `OPENAI_API_KEY`。若本地服务无需鉴权，密钥字段可填任意占位值。服务必须支持工具调用与 JSON Schema 输出。CPU 推理较慢时可设置 `AGENT_TIMEOUT_MS=220000`。

打开 [http://localhost:4000](http://localhost:4000)，从原入口填写活动并生成手册。开发者工具的 Network 面板里，`/api/battle-books/generate` 响应中的 `agentTrace.engine` 可区分 LangGraph 生成和模板降级。没有高德密钥时路线工具返回估算或待核实提示。

小型本地模型可以设置 `AGENT_OUTPUT_MODE=compact`。LangGraph 仍根据活动信息选择和执行工具，再由模型生成去程、入场、散场三条个性化提示，填入既有手册的对应阶段。默认模式由模型生成完整手册。结果中 `agentTrace.outputMode` 会标记所用模式。
