# 黄金機関｜Pachinko Pusher

[**在线游玩**](https://pachinko.tangshuyang.com/)　·　[离线单文件（Build 1）](https://github.com/tsy-fred/pachinko-pusher/releases/download/v20261230-b1/pachinko-pusher.html) · [跟达摩学一局](https://pachinko.tangshuyang.com/#tutorial)　·　[下载源码 ZIP](https://github.com/tsy-fred/pachinko-pusher/archive/refs/heads/main.zip)

一枚金币，先玩柏青哥，再玩推币机。瞄准上半场的钉阵，让金币弹向「月」「日」「福」。落下的金币会堆在推板前，等下一次推进，把整座金塔挤下前沿。

[![日文版黄金大祭，推板前的金塔与上方钉阵](docs/screenshots/festival.jpg)](https://github.com/tsy-fred/pachinko-pusher/releases/download/v20261230-b1/pachinko-pusher-v4.mp4)

**[▶ 下载 45 秒宣传片](https://github.com/tsy-fred/pachinko-pusher/releases/download/v20261230-b1/pachinko-pusher-v4.mp4)**　日语配音 · V4 · 1080p · MP4（约 107 MiB）

片中预设了手牌、改造和部分演出时机。命中、倒塔和回收由游戏模拟计算。

*A browser arcade game that combines pachinko and a coin pusher. Play offline with Japanese or Simplified Chinese controls.*

## 第一局怎么玩

左上角点「简体中文」切换语言，进入「教学与试玩 → 新手教学」。达摩会用日语配音和中文字幕带你练习投币、拍打、手牌连携和抽奖。想先看看机台全力运转的样子，在首页按 **F** 或点达摩的鼻子。

| 操作 | 桌面 | 手机 |
| --- | --- | --- |
| 瞄准、调角度 | 移动鼠标，滚轮调角。也可用 A / D 和方向键 ← / → | 拖底部滑块，点两端箭头 |
| 投币 | 点击盘面或按空格，长按连射 | 长按「投币」，另一根手指调瞄准 |
| 会心拍打 | 按住 Q 或 E，亮蓝时松开 | 按住「左拍」或「右拍」，亮蓝时松开 |
| 打出手牌 | 数字键预览，再按一次使用。Shift + 数字直接出牌 | 点手牌，选择使用或弃牌 |

![中文版无尽模式，金币从左侧钉阵落向推板](docs/screenshots/play.jpg)

**试试推倒右侧那座塔。** 把准星移到塔后，先连投几枚，等塔靠近边缘再松开右拍。想多试几种推法，在无尽模式按 **C** 选改造，装上两张同系改造就能解锁奥义。

## 带着手牌去巡礼

巡礼每四层遇到一位限时守关者。过关后，币堆、手牌和改造会跟你一起进入下一层。拿到「塔」和「力量」时，瞄准同一列，先出「塔」，六秒内接「力量」，就能触发雷火连携。

| 达摩教学 · 第一步 | 第 16 层 · 大蛇 |
| :---: | :---: |
| <img src="docs/screenshots/tutorial.jpg" width="300" alt="竖屏教学，拖动底部滑块练习瞄准"> | <img src="docs/screenshots/orochi.jpg" width="300" alt="竖屏守关练习，大蛇在钉阵中移动"> |
| 拖动金色滑块，观察炮口位置。 | 追着蛇头打中三次，还要回收 376 枚。 |

想直接挑战大蛇，选「教学与试玩 → 守关练习 → 大蛇」。所有金币只在游戏内计数，无现金投注、奖品或兑换。

## 本机试玩

下载并解压源码，保留同目录的 `src/` 和 `assets/`，用浏览器打开 `index.html` 即可。游玩无需安装依赖或启动服务器。默认日文，支持简体中文。

存档保存在当前浏览器。线上、离线和不同文件路径可能各自存档。换设备或换入口前，先在设置里导出记录，再到新入口导入。

## 开发与打包

使用 Node.js，在仓库根目录运行以下命令。

```sh
# 运行物理、玩法和存档测试
node --test tests/machine.test.cjs tests/revision.test.cjs tests/risk.test.cjs

# 将脚本、样式、图片和声音打包为 dist/ 下的单个 HTML 文件
node tools/standalone.cjs
```

| 想改什么 | 从这里读起 |
| --- | --- |
| 钉阵、推板、金币结算 | [board.js](src/board.js) · [forge.js](src/forge.js) · [machine.js](src/machine.js) |
| 巡礼路线和守关者 | [journey.js](src/journey.js) · [expedition.js](src/expedition.js) · [guardian.js](src/guardian.js) |
| 教学和简体中文 | [tutorial.js](src/tutorial.js) · [language.js](src/language.js) · [chinese.js](src/chinese.js) |
| 本地存档和迁移 | [storage.js](src/storage.js) |

## Contributors

- [tsy-fred](https://github.com/tsy-fred) · 游戏设计、开发与维护
- [OpenAI Codex](https://openai.com/codex/) · AI 编程助手，协助开发、测试和文档编写

## 授权

代码采用 [MIT](LICENSE)。美术、录音与截图保留权利，允许原样分享完整游戏。发布修改版时请替换原素材或另行取得许可。详见[素材使用说明](ASSETS.md)。

Code is MIT licensed. Game media and screenshots are reserved. Sharing the complete, unmodified game is permitted under the [asset terms](ASSETS.md).

**v20261231 · Build 2**　/　[tsy-fred](https://github.com/tsy-fred)
