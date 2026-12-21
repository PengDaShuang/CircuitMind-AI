# 架构与测试

[返回首页](../README.md) · [操作手册](guide.md) · [架构图源文件](images/architecture.svg) · [流程图源文件](images/workflow.svg)

## 从电路到读数

![前端、共享计算模块、本机服务和可选模型服务的关系](images/architecture.png)

实验台把每个元件的端点和连线传给求解器。求解器先合并等电位端点，选取参考节点，再把未知节点电压、电压源和闭合开关的支路电流列入同一组方程。求解后根据各支路的参考方向计算电压、电流和功率，并检查电流守恒及功率平衡。

浏览器可直接调用共享求解器。在线提问时，本机服务把当前电路交给相同的求解器，按模型的工具调用返回结果。用户可在助教页面展开工具记录。服务只监听本机回环地址，模型配置由同一进程下的标签页共享。完整功能需要本机 Node.js 服务，单独托管静态文件无法提供助教接口。

![从接线、求解到练习、批改与错题重练](images/workflow.png)

## 本地开发

在项目根目录安装依赖，使用两个终端分别运行后端和前端。

```sh
npm ci --include=dev
npm run api
```

```sh
npm run dev
```

开发时使用 Vite 打印的网址。Vite 将 `/api` 请求代理到 `127.0.0.1:4173`，因此开发时请保留后端默认端口，先停止已运行的同端口服务。

## 验证改动

```sh
npm test
npm run build
npm run test:startup
```

- 核心测试覆盖直流、波形、学习记录和工具调用。
- 构建会运行 TypeScript 类型检查，再用 Vite 和 esbuild 分别打包界面与服务端。
- 启动测试复制构建产物到临时目录，检查本机首页、脚本、样式、图标、离线接口和重复启动。测试不会打开浏览器或读取用户的模型设置。

[持续集成配置](../.github/workflows/ci.yml) 使用 Ubuntu 和 Windows 两组环境，在推送、拉取请求或手动触发后安装依赖并执行上述检查。仓库无需配置模型密钥。实际运行结果以对应提交的 Actions 日志为准。

### 可选的浏览器验收

完成构建后，使用已安装的 Microsoft Edge 执行下列命令。也可以通过环境变量 `EDGE_BIN` 指定本机 Chromium 系浏览器的可执行文件路径。

```sh
npm ci --prefix qa
npm run test:ui
```

两个流程分别启动临时本机服务和新的浏览器上下文，无需预先启动实验室。演示测试检查七个步骤和退出还原，交互测试覆盖接线、改值、存档、CSV 导出、波形读数、答题与错题重练。日志和截图写入 `test-results/`，不会被 Git 跟踪。

## 代码索引

| 文件或目录 | 内容 |
| --- | --- |
| `src/main.tsx`、`src/Tutor.tsx` | React 入口、演示调度、离线分析、对话和模型配置 |
| `src/Board.tsx`、`src/Lab.tsx`、`src/model.ts` | SVG 交互、参数编辑、存档、接线与直流预设 |
| `src/engine.ts`、`src/Scope.tsx` | 共用数值内核、波形传输函数及 Canvas 显示 |
| `src/Study.tsx`、`src/topics.ts`、`src/bank.ts` | 知识图谱、题库、批改和学习记录 |
| `server/index.ts`、`server/createApp.ts`、`server/agent.ts` | 服务入口、本机 HTTP 路由、模型编排与工具 |
| `dist/public`、`dist/server.mjs` | 本地生成的前端和服务端构建产物，仓库不跟踪 |
| `tests/*.test.ts` | 数值、案例、题库与助教接口测试 |
| `scripts/` | 版本检查、本地启动器与启动测试 |
| `qa/` | 独立安装的 Playwright 浏览器验收脚本 |
| `THIRD_PARTY_NOTICES.txt` | 前端与构建工具的第三方许可 |

`npm test` 使用 Node.js 测试运行器和 tsx。引擎测试将波形积分结果与闭式解或独立采样比较，案例测试复算供电电流与功率平衡，学习模块测试检查答案、判分、错题和统计。接口测试在本机临时端口启动服务，注入固定协议报文，检查真实工具执行、参数校验和错误处理。该测试不读取 `.env`，不访问外部模型，无法据此推断模型回答质量。
