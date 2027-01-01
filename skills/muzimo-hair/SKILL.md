---
name: muzimo-hair
description: Fit or revise a Muzimo character’s hairstyle, bangs, hairline, strand shading and silhouette. 适用于已有角色的发型还原、发束太厚、发根悬空、头发像橡皮泥或高光发白。保留现有脸型和工作室。
---

# Muzimo Hair · 发型和发丝

从本文件的真实位置向上两级找到 Muzimo 根目录。若通过链接安装，先解析链接。以下命令在含 `package.json`、`engine/` 和 `characters/` 的根目录执行。指定已有角色的 ID，沿用用户认可的参考，不需要重新出定妆图。

**先识别 V15。** 木子三套造型共用 `finish: 'v15'`。保留整套发束、碎发、切线、发根遮挡和惯性。改色只动 `color`。若已关联本地 V15，改形状从上游生成器开始，按[同步步骤](../../references/hair.md)核对光照和动作。普通用户直接用仓库内置版。下方第 3、4 步只适用于自由发束。

1. 找到 `characters/<id>/character.mjs` 的 `hair` 和目标 `looks`。记录原有种子、分缝、脸宽、眼镜和最显眼的轮廓。只看问题时先展示观察与建议，保留形象包。改发型时仅动已指定的层。
2. 读 [发型和引导线](../../references/hair.md) 和 [五关中的头发检查](../../references/gates.md)。先执行 `npm run sheet -- <id> --view hair`。另存要比较的旧图，同名审看图下次会更新。第 6 格可看隐藏头发后的脸和耳根。
3. 先判断大轮廓，再选发束。可从 9 种预设和 4 种刘海开始。贴近参考时用 `tracer` 和 `at` 画发根、中段转折、脱离头皮的位置和发梢。沿发束独立控制宽度、厚度和扭转。让少数细缕打破外轮廓，内层用 `fine: true`。直接替换某套的 `hair.locks` 会替换整组，保留未改的分组。
4. 固定发型和随机种子，只切换材质看差别。保留原有字段，用下面的参数做一次对照。

```js
// 合并到既有 hair 对象中
{ finish: 'combed', silk: true, strands: 0.85, loose: 0.4, crease: 0.7 }
```

- 边缘像头盔时，用白模检查发束厚度、分叉和末端收尖。只加发丝密度不会改变大轮廓。
- `vinyl` 是光滑发块。细发丝用 `combed`，浅色二次元风格可试 `silk: true`。高光发白时先检查底色、光泽和发丝方向，转动视角看亮带是否移动。
- 发缝露底时先校正发根，避免压低整个发型。耳后和后颈也要看，给耳朵、镜腿及衣领留空间。

重出 `--view hair`，复查俯视、背面、低头、转头。用 `--view face` 检查闭眼、眉毛和眼镜。若只改某套，在各命令末尾加 `--look <look-id>`。报告改到的发束、参考看不见的推断和改前改后的点数。需要交付网页时运行 `npm run check -- <id>`。

其他 Three.js 角色可借鉴 [引导线与发束](../../engine/figure/strands.mjs) 的 `strandGuide` 和 `combLock`。先对齐本地坐标、头顶与耳根，试一缕并检查背面。Muzimo 的预设依赖自身头型，不承诺任意 GLB 自动适配。
