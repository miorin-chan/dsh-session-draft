# 会话草稿

[English](README.md)

空闲会话的输入框有未发送文字时，侧栏标题左侧显示铅笔。
原生的运行、待审批和未读完成提示优先。
铅笔使用原生会话行左侧插槽，原生空白行和归档行没有这个插槽。

与 **会话列表视图** 同时启用时，有草稿的会话会留在「需关注」列表中。

需要 DeepSeek Harness 0.2.2-rc.5 或更新版本。可在 **列表模块化改良计划** 内启用 **会话草稿**。
若从源码独立安装，先在检出目录运行 `pnpm install` 构建插件，再在「插件 → 添加插件」中选择该目录。

[项目文档](docs/README.md)

## 界面截图

侧栏中的铅笔标出有未发送文字的空闲会话。

**草稿标记**

<picture> <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/main-dark.png"> <img
width="272" alt="侧栏中有未发送草稿的会话及其铅笔标记" src="docs/assets/screenshots/main-light.png"> </picture>

