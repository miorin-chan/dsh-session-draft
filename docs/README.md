# 项目文档

- [使用说明](../README.zh.md)
- [产品设计](DESIGN.md)
- [实现说明](IMPLEMENTATION.md)
- [开发约定](../AGENTS.md)

## 验证

升级后复验输入、清空、切换会话、刷新、原生状态优先级，以及聚合包内单独停用草稿时的列表行为。
新检出后在项目根运行 `pnpm install --frozen-lockfile`，安装依赖并构建插件。
改动源码后用 `pnpm run build` 更新产物，再运行 `pnpm run check`，并从工作区根运行插件骨架检查。
