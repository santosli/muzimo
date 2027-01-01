# Muzimo · 从一张角色图到 3D 口播工作室

[English](README.md) · 简体中文

给 AI 编程助手（Claude Code、Codex 等）用的 skill，附一套做好的口播工作室。你给一张角色图，AI 先用生图工具画出它的 Q 版 3D 定妆图，你点头以后照着捏成会动的小人，再打包成一个网页文件。双击打开，导入一段声音，口型、表情、手势和机位就自动排好了，可以直接导出视频。

![工作室](docs/studio.jpg)

## 能做什么

- **对口型**：导入音频或直接录音，口型从声音里算出来，哪种语言都行，不用语音模型。
- **自动排表演**：按重音、停顿安排表情、手势、眼神和机位，每一段都能在时间线上拖。补上台词或导入字幕后，动作会跟着意思走。
- **自动评审**：换了衣服、改了角色，一条命令把每个手势逐帧量一遍，找出袖子戳进领口、手陷进脸或身体的地方，给出第几秒、陷了多深和画着红线的图。
- **换装、调姿、换背景**：几套衣服可以在中途切换；打开骨架直接拖手脚；背景可以用自己的图，也可以透明或绿幕。
- **导出**：MP4 视频、PNG 图片、带骨架和动画的 GLB 模型，以及能再次打开的项目文件。
- **一个文件**：约 1.4 MB 的网页，不联网，不用装东西，可以直接发给别人。

示例角色是**木子**。默认穿黑色骑士夹克，打开「换装」可以换成演播室的深色衬衫或咖啡馆的红色开衫。试用示例无需调用 AI。

## 装起来

需要 Node.js 20 以上和桌面版 Chrome。在 Muzimo 仓库根目录执行下列命令。Chrome 装在其他位置时可设置 MUZIMO_CHROME。

```bash
npm ci
npm run doctor
npm run build -- muzi
```

打开 `dist/muzi/studio.html`。

不带角色 ID 时，`npm run build`、`npm run sheet` 和 `npm run check` 默认使用木子。制作其他角色时传入自己的 ID。

![木子的三套衣服](docs/wardrobe.jpg)

## 做自己的角色

**先准备一个生图工具，最好是 [Codex](https://github.com/openai/codex)**（装好并登录就行，用你自己的额度）。AI 会先画一张定妆图，再照着它做模型。用别的生图工具、或者自己去网页上生成也可以，提示词和素体图会替你备好。都没有也能做，但精度会下降很多，只能抓住大特征。

这一步会把你的角色图发给你选的生图服务，其他步骤都在本机完成。

可以在仓库根目录打开 AI 助手，先读 [主 Skill](SKILL.md)，也可以只读下面某个专项入口。

| 入口 | 适用任务 |
|---|---|
| [muzimo](SKILL.md) | 从角色图开始，建立形象包，做出整套口播工作室 |
| [muzimo-hair](skills/muzimo-hair/SKILL.md) | 单独调整发型、刘海、发束走向与光泽 |
| [muzimo-clothing](skills/muzimo-clothing/SKILL.md) | 调整领口、衣料和鞋子，或加一套造型 |
| [muzimo-inspection](skills/muzimo-inspection/SKILL.md) | 对照多角度审看图，复查动作与导出 |

**按需安装**　以下示例适用于支持目录链接的本地客户端。只用头发可只装一个入口。四个入口共用同一份仓库，保留完整目录。每个客户端的技能发现方式可能不同，未自动发现时可直接指定上面的文件。

```bash
npm run skills
npm run skills -- --link "$HOME/.codex/skills" muzimo-hair
npm run skills -- --link "$HOME/.claude/skills" muzimo muzimo-hair muzimo-clothing muzimo-inspection
```

将目录替换成自己的客户端技能目录，按需选择名称。链接工具遇到同名冲突会停止。主入口和专项入口共用同一份引擎。请保留完整的 Muzimo 仓库。重新打开客户端后即可尝试。

> 用 Muzimo 照这张图做一个 3D 小人。图片在 ~/Desktop/我的角色.png

它会先看图列出特征，出定妆图给你确认，再按体型、脸、头发、衣服、动作五关来做。每一关都和定妆图并排比，还会把定妆图的轮廓叠在模型上，哪里多了少了一眼就能看出来。

![示例角色的总图](docs/sheet.jpg)

上面是木子的多角度和表情实拍。示例形象包使用木子的 [V15 头发系统](references/hair.md)，包括细发丝、方向高光、发根遮挡和发束惯性，另有[翻领和包边](characters/muzi/tailoring.mjs)，以及[骑士夹克](characters/muzi/rider.mjs)的拉链、立领、袖箍和系带短靴，可以照着做自己的衣服。给自己的角色准备定妆图后，审看页会把参考放在模型旁边。

想自己动手也行，形象包就是一个文件，大部分是数字和颜色：

```bash
npm run new -- hero --name 小英雄 --image ~/Desktop/hero.png
npm run portrait -- hero
npm run sheet -- hero --view face
npm run check -- hero
```

| 命令 | 作用 |
|---|---|
| `npm run doctor` | 检查电脑能不能跑 |
| `npm run new -- <id>` | 建一个新角色 |
| `npm run portrait -- <id>` | 出定妆图；`--note "…"` 改一处，`--turn` 出四面，`--ruler` 打上格子量尺寸，`--brief` 只备好提示词给别的工具用 |
| `npm run sheet -- <id>` | 出对比图，`--view shape face hair outfit motion` 分关看 |
| `npm run check -- <id>` | 打包并自动检查：断网打开、播放、换装、存取项目、四种导出 |
| `npm run review -- <id>` | 自动评审：每个手势逐帧找穿帮，报告在 `dist/<id>/review/index.html`；`--look` 只查一套，`--jobs 1` 少占电脑 |
| `npm run build -- <id>` | 只打包，得到 `dist/<id>/studio.html` |

写法见 [形象包](references/pack.md)、[头发](references/hair.md)、[自己搭东西](references/parts.md)。

## 自动评审

```bash
npm run review -- hero
```

![自动评审的姿势墙](docs/review.jpg)

一格是一个姿势，绿的没事，红的穿帮。示例木子三套衣服共 7,872 个姿势，在一台 Mac 上约一分钟量完。同一把尺子量，修之前有 1,913 个穿帮，照着报告改完袖子和四个手势，现在是 0。

它直接量模型，不看截图。站着时本来就缝在一起的部分会先记下来，抬手以后多出来的才算穿帮。它查袖子和领口、手和头、手臂和身体这三处。头发、裙摆、腿、两只手臂互相碰到，以及你在工作室里拖出来的姿势不查，像不像也要自己看图。

## 项目与目录

「保存项目」下载 `.muzimo` 文件，其中包含录音、动作、机位、服装时间线和自选背景。用对应角色的工作室打开，也可以拖入。用旧版 `.chibi` 文件时，打开并另存一份即可迁移。新版文件需要用新版工作室打开。要重建工作室，还应保留形象包。

| 目录 | 作用 |
|---|---|
| `engine/` | 人物建模、骨骼动作、舞台、音频和项目格式 |
| `studio/` | 浏览器界面、时间线、编辑和导出操作 |
| `skills/` 与 `references/` | 三个专项入口与共用建模手册 |
| `characters/` | 每个角色一份形象包。仓库只附带木子 |
| `tools/` 与 `tests/` | 打包、对照、离线验证和回归测试 |

`npm test` 运行单元测试。运行 `npm run check -- muzi` 会重建示例网页，并替换和清理 `dist/muzi/check/` 下的测试输出。

## 做不了什么

- 只有 Q 版人形，身高和四肢比例固定。写实的人、四脚动物、机器人做不了。
- 是照着图**重新捏一个**，不是从图片直接还原三维。特征明显的角色会很像，靠画风取胜的角色会差一些。
- 自动编排只听声音，不认字，也不会替你配音。补台词以后按意思配动作，目前只认中文，别的语言还是按语气来。
- 视频导出要用支持 WebCodecs 的浏览器，桌面版 Chrome 和 Edge 都行。

## 图和角色的版权

你做的角色（形象包、参考图、对比图）默认都不会进 Git，留在自己电脑上。想分享哪一个，再单独 `git add -f`。分享前请核对角色、参考图和配件的使用权。网页内的第三方依赖保留各自的许可。

## 许可

代码是 [MIT](LICENSE)。打包出来的网页里含有 [three.js](https://github.com/mrdoob/three.js)（MIT）和 [mediabunny](https://github.com/Vanilagy/mediabunny)（MPL-2.0，未修改），许可全文在网页的「使用说明」里。
