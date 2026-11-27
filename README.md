# dsh-workflow-kit

把两个自研的 DSH 小插件合成一个包：**回合提示词注入** + **任务看板 ↔ 会话双向跳转**。
两者功能互不依赖，共用一个 bundle 与一次安装，避免为两个几十 KB 的功能装两个插件。

> 版本 0.1.0 · 适用 DSH ≥ 0.2.2-rc.5 · 客户端平台 `web`

## 包含的功能

### 1. 回合提示（turn-prompt）

在输入框那一行加一个控件：给**下一轮**对话附加一段临时指令（"这次只看结论""按表格回答"之类），发出去即生效，不改系统提示词、不污染长会话。

### 2. 看板 ↔ 会话跳转（session-link）

- 从任务看板的卡片直接进入它对应的会话；
- 从会话行的菜单把当前会话挂到某张卡片上；
- 两侧都记住关联，换会话不影响。

## 安装

```bash
# 在 profile 目录（默认 ~/.dsh/profiles/web）
pnpm add dsh-workflow-kit
```

或在 **设置 → 插件** 里安装本包；它带 `dsh.bundle.patch`，装好即自动插入一行 `workflow-kit`。

安装后重启 DSH（Host 半需要重新加载），客户端刷新页面即可看到输入框控件与卡片入口。

## 结构

```
dsh-workflow-kit/
├── index.js              Host 半：依次挂载两个功能
├── client.js             Client 半：把两个功能的原始 bundle 内联后组合
├── cordis.patch.yml      装配补丁（一行）
├── turn-prompt/          功能一：原样保留（index.js / client.js / locale / docs）
└── session-link/         功能二：原样保留（index.js / client.js / locale / docs）
```

两个功能的代码**逐字节保留**在各自子目录里，顶层只做挂载与组合：

- Host：`index.js` 里对两个 `apply` 各调一次，任一失败不会拖垮另一个；
- Client：把两个原始 bundle 内联，临时重定向 `window.__ModuleLoader__` 捕获它们的工厂，再统一 `apply`，并把两者的 `inject` 取并集。

好处是上游任一功能的修复可以直接覆盖对应子目录，不需要重新"合并"。

## 开发

```bash
node --check index.js
node --check client.js
```

## 许可

MIT
