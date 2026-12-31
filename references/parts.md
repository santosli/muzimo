# 自己搭东西

`parts(k)` 里可以搭只有这个角色才有的东西。`k` 是工具箱，每件东西先选挂在哪，再选怎么做。

```js
parts(k) {
  const g = k.joint(k.on('head'), 'Star_Clip', 104, 214, 92);   // 挂在头上，给个位置
  g.rotation.set(-0.1, 0.75, 0.2);
  k.oval(g, 'Star_Dot', k.solid('#ffcf4a', 0.4), [0, 0, 0], [13, 13, 6]);
}
```

每件东西的名字不能重复，重名会被 `check` 拦下来。左右各一个就用 `for (const s of [-1, 1])`，`s = 1` 是角色的左边。

## 挂在哪

| `k.on(…)` | 坐标怎么算 |
|---|---|
| `head` | 下巴是 0，头皮顶 315，头发外沿顶上约 350，脸的最前面 z 约 140 |
| `hair` | 同 `head` |
| `chest` | 站着时的全身坐标：腰 300–340，胸 440–490，领口 555 |
| `hips` | 同上，不跟着上身转。尾巴、背后的大蝴蝶结挂这里 |
| `skirt` | 同上，但会跟着裙摆飘。围裙挂这里 |
| `handR` `handL` `forearmR` `armR` `footR` `calfR` `thighR` … | 以那个关节为原点 |

不想手算位置，用现成的面：

- `k.torso(a, y, lift)` 上衣表面上的点。`a` 是绕身体的弧度，0 正前，`Math.PI` 正后；`lift` 离布料多高，贴片用 3–5。
- `k.skirtPoint(a, v, lift)` 裙子表面，`v` 从 0 腰到 1 裙摆。
- `k.hairShell(az, y, out)` 头皮外面的点，`az` 用角度。返回 `{x, y, z}`。
- `k.leg(s, a, y, lift, 'calf')` 光腿表面的点，已经换算成挂在 `calfR` 或 `thighR` 上的坐标；挂大腿就把最后一项写成 `'thigh'`，腿环用它。盖住脚踝或膝盖的东西（堆堆袜）写 `'hips'`，做完套一层 `k.withLegs`，不然一走路皮肤就从后面顶出来。`s` 是 −1 或 1，`y` 是全身坐标。
- `k.shoe(s, a, t, lift)` 洞洞鞋鞋面上的点，返回 `{ at, out }`：位置和朝向。`t` 从鞋底 0 到鞋口 1。挂在 `footR` 上。
- `k.skull.front(x, y)` 脸表面在这个位置的 `z`。雀斑、贴纸、伤疤用它贴在脸上。

袖子没有现成的面：挂在 `forearmR` 上，手臂沿 `−y` 往下，袖子半径大约 26 加上 `sleeve.wide`。条纹不用自己贴，用 `top.stripe`。

## 用什么做

材质：`k.cloth('#颜色', { weave: 'canvas', scale: 0.7 })` 布，`weave` 见 [pack.md](pack.md)，`scale` 小于 1 纹路更细，都可以不写。布还有三样：`ground: '#颜色'` 是第二股线的颜色，针脚用 `color`、缝里用 `ground`，双色毛衣靠它；`bold: true` 让纹路对比更强，整块会暗一点；`shadow: '#颜色'` 是白布影子里带的颜色，不写就是灰的，动漫里的白衣服常用淡紫 `#a7a3dc`。`k.solid('#颜色', 粗糙度, 金属感)` 硬的，`k.skin` 角色自己的皮肤，`k.hairMaterial` 只能给头发用。

头发长在自己搭的东西上时（兽耳、尾巴、呆毛）：

- `k.lock(挂在哪, '名字', { at: [[x, y, z], …], width, depth, shape, face, round, color })` 一缕和头发一样的毛，写法见 [hair.md](hair.md) 的 `at`。坐标是挂的那个东西自己的。
- `k.fur(做好的曲面, { count: 4000, length: 13, lift: 0.22, width: 0.6, where: (p, n, c) => true })` 在曲面上种一层短毛，颜色跟着曲面走，顺着曲面的第二个方向长。`where` 决定哪里长：`p` 位置，`n` 朝向，`c` 那里的颜色（线性值）。只有 `finish: 'combed'` 时才有。下面那层曲面不要加发光，导出以后会从毛缝里透出白点。

缝线：`k.stitch(挂在哪, '名字', [[x, y, z], …], { color, length: 5.5, gap: 3, r: 0.7, closed: false })`，一针一针的，点要比布面高 1 左右。领边、下摆、裤脚加一道，衣服立刻像真的。

接着说材质：粗糙度 0.1 很亮，0.9 很哑。自己搭的布料零件用了 `weave`，就不要再用形状去做罗纹，两样会打架。

| 写法 | 做出来的东西 |
|---|---|
| `k.joint(父, 名, x, y, z)` | 一个空的支点。几个零件挂在它下面，就能一起移动、一起转 |
| `k.oval(父, 名, 材质, [x,y,z], [半径x,y,z])` | 球、扣子、毛球 |
| `k.box(父, 名, 材质, [x,y,z], [宽,高,厚], 圆角)` | 方块、牌子、背包 |
| `k.cylinder(父, 名, 材质, [x,y,z], 半径, 高)` | 圆柱，竖着的。要它朝前就 `.rotation.x = Math.PI / 2` |
| `k.torus(父, 名, 材质, [x,y,z], 半径, 管粗, [拉伸x,y,z])` | 圆环，正对前方。要它平躺（围巾、腰带）就 `.rotation.x = Math.PI / 2` |
| `k.tube(父, 名, 材质, [[x,y,z], …], 粗)` | 绳子、发箍、茎 |
| `k.blade(父, 名, 材质, {…})` | 扁的、带弧度的：兽耳、翅膀、叶子、鱼鳍、羽毛 |
| `k.bow(父, 名, 材质, { size, tails, droop })` | 蝴蝶结，朝前。返回一个组，自己设位置和朝向 |
| `k.frill(父, 名, 材质, [[x,y,z], …], { width, waves, out })` | 沿一条线的花边，`out` 是花边伸出去的方向 |
| `k.coat(父, 名, 材质, 横格, 竖格, (u, v) => [x, y, z, [r, g, b], u, v], { wrap, flip })` | 任意曲面，上面这些做不出来时用。`wrap: true` 是左右接成一圈；从外面看是黑的或看不见，就加 `flip: true` 翻面 |

## 几个形体融成一整张

肩膀接胸口、两条裤腿接腰，用球和圆柱拼，中间一定有缝，一动就裂开。用这一组：

```js
const waist = k.trunk(k.profile([[300, 90, 60, 60], [410, 74, 55, 56]]));       // 每行：高度、半宽、前、后
const legs = [-1, 1].map((s) => k.limb([s * 46, 345, 0, 50], [s * 54, 296, 0, 50]));   // 两头各是 [x, y, z, 半径]
const shape = (x, y, z) => k.melt(k.melt(legs[0](x, y, z), legs[1](x, y, z), 6), Math.max(waist(x, y, z), 330 - y), 26);
k.withLegs(k.moulded(k.on('hips'), 'Shorts', k.cloth('#f3f1f6', { weave: 'canvas' }), shape, [[-116, 302, -84], [116, 414, 84]]));
```

- `k.melt(甲, 乙, 宽)` 把两个形体融在一起，宽度越大，中间填得越满。
- `k.moulded(父, 名, 材质, 形体, [最小角, 最大角])` 变成一张皮。碰到框边的地方是开口，裤脚、裤腰就这样留出来。
- `k.withLegs(零件)` 让挂在 `hips` 上的零件跟着腿、膝盖和脚踝弯，裤子、堆堆袜、裤脚的缝线、贴在裤子上的带子都要套一层。
- `k.bust({ body, from, to, shoulder, height, size })` 胸口、肩膀和上臂的整张皮，露肩的衣服用。返回的 `at(a, y, lift)` 是它表面上的点，衣服沿着它做。

`blade` 的写法：

```js
k.blade(g, 'Ear', k.solid('#ffffff', 0.6), {
  spine: [[0, 0, 0], [8, 40, 4], [14, 78, 0]],   // 从根到尖的中线
  width: [26, 24, 0.5],                          // 沿中线的半宽
  thick: 8, cup: 0.3,                            // 厚度，往里凹多少
  normal: [0, 0, 1],                             // 正面朝哪
  color: '#5a4634', under: '#f3c9bd', rim: '#4a3828',   // 正面、背面、边
});
```

材质写白色，颜色写在 `color` 里，不然会乘两遍变深。

小工具：`k.mix(a, b, t)` 取中间，`k.clamp(x)` 限在 0–1，`k.ramp(x, 从, 到)` 平滑地从 0 到 1，`k.profile([[位置, 值], …])` 把几个点连成一条曲线再取值，`k.sin` `k.cos` `k.PI` `k.TAU`。

`oval` 最后可以加两个数，是横竖切几格，很小的东西写 `12, 8` 就够。

## 例子

**猫耳**（记得 `ears: { style: 'none' }`）

```js
for (const s of [-1, 1]) {
  const g = k.joint(k.on('head'), 'Cat_Ear_' + s, s * 86, 304, 6);
  g.rotation.set(-0.1, 0, s * -0.35);
  k.blade(g, 'Cat_Ear_Out_' + s, k.solid('#ffffff', 0.7), { spine: [[0, -18, 0], [0, 34, 2], [0, 88, -4]], width: [46, 34, 1], thick: 13, cup: 0.15, color: '#4a342b', under: '#4a342b' });
  k.blade(g, 'Cat_Ear_In_' + s, k.solid('#ffffff', 0.8), { spine: [[0, 0, 12], [0, 32, 14], [0, 70, 7]], width: [28, 21, 1], thick: 3, cup: 0.1, color: '#f2b8ad', under: '#f2b8ad' });
}
```

**雀斑**

```js
[[-76, 70], [-62, 62], [-88, 60], [72, 69], [60, 61], [86, 63]].forEach(([x, y], i) => k.oval(k.on('head'), 'Freckle_' + i, k.solid('#c07a52', 0.8), [x, y, k.skull.front(x, y)], [2.6, 2.2, 1.2], 12, 8));
```

**胸前贴一块**（口袋、徽章、围兜）

```js
k.coat(k.on('chest'), 'Pocket', k.cloth('#f6d48a'), 44, 18, (u, v) => {
  const a = k.mix(-0.7, 0.7, u), y = k.mix(324, 392, v);
  return [...k.torso(a, y, 3.6), [1, 1, 1], u, v];
});
```

**围巾**

```js
k.torus(k.on('chest'), 'Scarf', k.cloth('#c8433a'), [0, 556, 2], 50, 17, [1, 1, 1]).rotation.x = Math.PI / 2;
k.tube(k.on('chest'), 'Scarf_End', k.cloth('#c8433a'), [[26, 545, 58], [34, 500, 74], [36, 440, 72]], 14);
```

**耳机**

```js
const arc = Array.from({ length: 15 }, (_, i) => { const a = k.mix(-1.5, 1.5, i / 14); return [k.sin(a) * 192, 160 + k.cos(a) * 206, -6]; });
k.tube(k.on('head'), 'Headband', k.solid('#2c2f3a', 0.4), arc, 9);
for (const s of [-1, 1]) k.oval(k.on('head'), 'Ear_Cup_' + s, k.solid('#2c2f3a', 0.4), [s * 188, 128, -6], [22, 46, 42]);
```

## 会动的东西

`parts` 返回一个函数，每一帧会被调用一次：

```js
parts(k) {
  const tail = k.joint(k.on('hips'), 'Tail', 0, 290, -66);
  // … 做尾巴
  return (p) => {
    const t = p.clock ?? 0;                                   // 时间，秒
    tail.rotation.y = 0.15 * k.sin(t * 1.4) + (p.follow?.hem ?? 0) * 0.03;   // 自己晃，再跟着转身甩
  };
}
```

`p.follow.hem` 是裙摆的惯性，`p.follow.crownX` `crownY` 是头发的惯性。要按 `clock` 算，不要用 `Math.random()` 或者自己累加，不然导出的视频和预览对不上。

## 注意

- 挂在胸前的东西（耳机、包、奖牌）尽量薄、往两边放。抱臂和托下巴时手臂会从它中间穿过，躲不开的就在交付时说明。
- 位置和大小都要是正常数字，算出 `NaN` 检查会报错。
- 脚底是 0，东西不要伸到地板下面。整个角色高出 1120 的部分，全身镜头里看不到。
- 单件的格子数（`coat` 的横格、竖格）40 左右就够圆了。
- 头两侧的东西要伸到头发外面，长发的外沿大约 170，短发约 150，波波头两侧约 185，头顶约 365。
