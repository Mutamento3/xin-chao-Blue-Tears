# 心潮-蓝眼泪 · xin-chao/‌Blue Tears

【心潮·念】专用前端美化设计。由于是演示版，接入时注意让机只接必要内容即可。

感谢派派日记老师开源心潮·念！
原项目指路：https://github.com/tianyupaipai-cmd/xinchao-nian


这是一个可以用手指改变海岸线的交互样板。拖动 16 项指标，海浪会沿着新的岸线起伏。切到夜晚，留在沙滩上的笔迹会泛起蓝光。
接入心潮时让机的真实数值变化挂钩上去即可。

**[下载单文件网页](https://github.com/kamukurakuroha/heart-tide/releases/latest/download/index.html)**，保存后用支持 WebGL 的浏览器打开。也可以从仓库下载 ZIP，解压后双击根目录的 `index.html`。运行时无需联网或安装依赖。

## 交互

- 拖动指标调整数值。部分指标超过 70% 会触发配色变化，多项同时满足时按 `src/theme.js` 中的顺序选取。
- 在沙滩空白处拖动绘画。笔迹默认保留约 15 秒。打开右上角菜单里的画笔可保留笔迹，再次点击会清空。
- 点击漂流瓶或星星阅读短笺。菜单还提供昼夜切换、刷新、时间记录和时间线。漂流瓶对应心潮中的闪念，星星对应持续念头，可以自行设置。
- 点击 ON / OFF 改变海浪速度。OFF 时海浪仍会缓慢移动。

页面使用演示数据。刷新按钮会在初始数值附近随机调整，重新加载会恢复初始状态。

## 本地开发

使用 Node.js 20 或更新版本，在仓库根目录运行

```sh
npm ci
npm run build
npm test
```

构建将样式、着色器和脚本打包到 `index.html`。修改 `src/` 后重新构建，并一起提交生成的页面。测试需要本机安装 Chrome。

| 想修改的内容 | 文件 |
| --- | --- |
| 页面结构、布局和按钮样式 | `src/page.html`、`src/styles/` |
| 初始指标、拖动、菜单事件 | `src/metrics.js`、`src/controls.js` |
| 色卡、阈值与优先级 | `src/theme.js` |
| 岸线采样、海面和沙滩材质 | `src/coast.js`、`src/ocean.js`、`src/shaders/` |
| 粒子、漂流瓶、沙画 | `src/particles.js`、`src/relics.js`、`src/sand.js` |
| 共享状态、尺寸和动画循环 | `src/state.js`、`src/main.js` |

如需对比已有版本，构建后运行以下命令，将路径替换为本地基准页面。测试固定随机数和动画帧时间，关闭 CSS 动画与过渡，在四种视口宽度下比较截图哈希。截图仅在内存中处理。

```sh
node scripts/check.mjs "/path/to/baseline.html"
```

## 许可

Copyright © 2026 Kuroha

本项目公开源码，仅按 [PolyForm Noncommercial 1.0.0](LICENSE) 授权【非商业用途】。
可依许可使用、修改和分发，分发时请保留许可及原作者署名。
