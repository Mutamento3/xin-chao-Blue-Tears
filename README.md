# 心潮-蓝眼泪 · xin-chao/‌Blue Tears

【心潮·念】专用前端美化设计。由于是演示版，接入时注意让机只接必要内容即可。

感谢派派日记老师开源心潮·念！
原项目指路：https://github.com/tianyupaipai-cmd/xinchao-nian


这是一个可以用手指改变海岸线的交互样板。十六项指标各是一条量到岸线的测线，读数高的地方海漫得远；拖动测线，海浪会沿着新的岸线起伏。切到夜晚，留在沙滩上的笔迹会泛起蓝光。

版面、按钮和时间线与「流明的家」里正式接上心潮的那一页一致：雾白底、发丝线、空心小方块节点、法文与中文成对的标签，图标是同一套发丝线描。

**[下载单文件网页](https://github.com/kamukurakuroha/xin-chao-Blue-Tears/releases/latest/download/index.html)**，保存后用支持 WebGL 的浏览器打开。也可以从仓库下载 ZIP，解压后双击根目录的 `index.html`。运行时无需联网或安装依赖。

## 页面上有什么

- **顶栏**：左边手写体标题和一行情绪标记；右边 ON / OFF 和三枚图标——变更时间线、留住沙画、昼夜。
- **测线**：按住一条左右拖改它的读数。部分指标超过 70 会让潮水换色，多项同时满足时按 `src/js/sea.js` 里 `TIDES` 的先后取；眼下给潮水定色的那几项，测线末端的小方块会填成薰衣草色。
- **沙画**：在干沙上按下划动。笔迹约 15 秒后从起笔处慢慢抹平；点亮「留住沙画」就不褪，再点一次清空。
- **漂流瓶和星星**：漂流瓶是闪念，星星是放不下的念头，数据里有才出现在沙滩上（最多三样），点开是一张纸条。
- **变更时间线**：上面三个时刻（最近结算、最近互动、情绪更新），下面一件件事：她来过、自己涨落、做梦、念头、睡着、醒来，各带哪几项动了多少。
- **ON / OFF**：关着时读数显示「—」、海退到最低、浪走得很慢，瓶子和星星收起来。

## 接真实数据

页面只认一种数据的样子，写在 `src/js/demo.js` 开头，演示数据也在那里。接入时不用改别的文件：

```js
// 取到新的一份读数就换上（岸线、读数、瓶子和星星、时间线一起跟上）
window.heartTide.show({ on: true, view: { mood, gauges, thoughts, times, log } });

// ON / OFF 要接真开关：收到 true / false，回一份新的数据
window.heartTide.turn = async on => { /* 去开、去关 */ return { on, view }; };
```

`gauges` 里每项的 `key` 对应 `src/js/main.js` 里 `LINES` 的第一项（心潮·念的十一股驱力加五条轴），`value` 是 0–100。接上真实数据后一般不再需要拖动改值，删掉 `main.js` 里「样板里测线能拖」那一段即可。

## 本地开发

使用 Node.js 20 或更新版本，在仓库根目录运行

```sh
npm ci
npm run build
npm test
```

构建把样式、脚本、字体和沙滩上的几张图打包进 `index.html`（约 430 KB）。修改 `src/` 后重新构建，并一起提交生成的页面。测试需要本机安装 Chrome。

字体裁成子集后直接写进页面。中文只留了页面里出现的字：改了 `src/` 里的中文文案，要重跑一次字体脚本再构建，否则新字会落回系统字体。脚本需要 Python 的 fonttools 和 brotli，两个参数是西文 woff2 所在目录和思源宋体 OTF 所在目录：

```sh
python scripts/fonts.py "/path/to/latin-woff2" "/path/to/noto-serif-sc"
```

| 想修改的内容 | 文件 |
| --- | --- |
| 页面结构、十六项的名字、按钮、时间线、纸条、拖动 | `src/js/main.js` |
| 演示数据、接真实数据的说明 | `src/js/demo.js` |
| 布局、配色、按钮和时间线的样式（夜潮只换一组变量） | `src/styles/maree.css` |
| 图标 | `src/js/icons.js` |
| 岸线采样、三层浪的节拍、潮水色卡与阈值 | `src/js/sea.js` |
| 海面和沙滩的着色器 | `src/js/glsl.js` |
| 沙画（白昼的沙垄和槽、夜里的光） | `src/js/sand.js` |
| 微粒、贝壳、漂流瓶和星星的摆放 | `src/js/shore.js`，图在 `src/assets/` |
| 各模块共用的现状（尺寸、昼夜、测线） | `src/js/stage.js` |
| 内嵌字体 | `scripts/fonts.py` 生成 `src/styles/fonts.css` |

如需对比已有版本，构建后运行以下命令，将路径替换为本地基准页面。测试固定随机数和动画帧时间，关闭 CSS 动画与过渡，在四种视口宽度下比较截图哈希。截图仅在内存中处理。

```sh
node scripts/check.mjs "/path/to/baseline.html"
```

## 许可

Copyright © 2026 Kuroha

本项目公开源码，仅按 [PolyForm Noncommercial 1.0.0](LICENSE) 授权【非商业用途】。
可依许可使用、修改和分发，分发时请保留许可及原作者署名。

页面内嵌的字体（Pinyon Script、Bodoni Moda、Cormorant Garamond、Italiana、IBM Plex Mono、思源宋体）各自按 SIL Open Font License 1.1 授权，不在上述许可范围内。
