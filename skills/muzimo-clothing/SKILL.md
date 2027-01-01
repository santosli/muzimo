---
name: muzimo-clothing
description: Tailor an existing Muzimo character’s outfits, footwear and accessories or add wardrobe variants. 用于单独更换服装、衣领、衣料、袖口、鞋子、配饰和多套造型，保留人物和表演。
---

# Muzimo Clothing · 衣服和换装

从本文件的真实路径向上两级进入 Muzimo 根目录。读取 [形象包的 outfit、looks 和 parts](../../references/pack.md) 与 [衣服审看标准](../../references/gates.md)。需要附件再查 [挂点与局部坐标](../../references/parts.md)。已有角色无需重建或重新生图。

## 选中正确的衣服

打开 `characters/<id>/character.mjs`。修改共用基础款才改顶层 `outfit`。改某一套只改 `looks[lookId].outfit`。保留已有 ID、第一套顺序和其他造型的覆盖，旧工程用这些 ID 恢复换装。新款可在 `looks` 末尾追加一个用户指定的独立键。如下例只展示覆盖项。

```js
rain: {
  name: '雨天外套', label: '雨衣',
  outfit: {
    top: { color: '#4d93bd', collar: 'shirt', collarSize: 1.45, weave: 'twill', length: 48 },
    sleeve: { type: 'long', wide: 3, color: '#4d93bd' }
  }
}
```

## 修改与验收

1. 对同一套先出 `npm run sheet -- <id> --view outfit --look <look-id>`，留存原图再改。没有 `looks` 时省略 `--look`。观察正、侧、背、领口、抬手和鞋，辨清领子属于内搭还是外套。
2. 先调领型、长度、袖宽、松量和下装轮廓。检查领边连续、翻面处厚度合理、静止和抬手都没有突出的尖角。若只在抬臂时出错，先查袖山和肩部的相对运动。缝线、扣子和装饰应随所属布面运动。
3. 定版后从 [织法样本](../../references/weaves.jpg) 和字段表挑选 `weave`，检查近景针脚与远景闪烁。衣料纹理和实体折痕分开处理。配饰按所属套装写入 `parts(k)`，避免换装后残留。衣料使用预设形变，不能保证任意版型的动态布料碰撞。
4. 重出同机位衣服图，再跑 `npm run sheet -- <id> --view motion --look <look-id>`。查肩肘、手腕、下摆和鞋底。再跑 `npm run review -- <id> --look <look-id>`，领口和袖子不能有红色。换回第一套再切回来，检查过渡中间帧和反向拖动。对照至少一套未改造型。记录套装 ID、观察角度、剩余问题。
5. 交付工作室时运行 `npm run check -- <id>`。若需要新的裁片、骨骼或引擎能力，说明限制及受影响模块，勿为修一套衣服改变所有角色。
