# 鲸梦工坊地图设计

把一句需求变成一张能通关的地图。工具：`wdw_map`（建图、读图、改图、校验、预览、列图）、`wdw_story`（任务、对话、触发器）、`wdw_playtest`（无头试玩）。

## 工作流

按顺序走，不要跳步：

1. **生成** — `wdw_map` `action: "create"`，`map_id` 用小写字母、数字、连字符，`brief` 写需求。模板会给出房间、闸门、守卫、任务链和 Boss。
2. **校验** — create 和 patch 的返回值里已经带 `problems`；要复查就 `action: "validate"`。有 problem 就修掉再继续。
3. **试玩** — `wdw_playtest`。`winnable` 必须是 `true`。
4. **修正** — 改地形、摆放、数值用 `wdw_map` `action: "patch"`；改任务、对话、触发器用 `wdw_story` `action: "patch"`。改完回到第 2 步。

试玩失败先看 `stuck.reason`、`quests` 和 `log` 尾部，再决定改什么。改两三轮还过不了，就把 brief 调保守（少一个 Boss、降一档难度、少一个区）重建，不要在坏掉的地形上继续打补丁。

## 不要从零写地图

模板保证四件事：从出生点能走到每个单位、每道闸门都有守卫守、任务链能打开所有闸门、Boss 在最后一个房间。**改模板，不要重写地形**。整份替换 `terrain` 或 `entities` 会把模板的保证一起丢掉。

插件自带的地图（`demo-lighthouse`）是只读的。要改它就 `create` 一个新 id。

## 路径写法

点分路径，第一段是文件名：`map`、`terrain`、`entities`、`defs`、`triggers`、`quests`、`dialogues`。数组用下标。**键名自己带点的，用双引号包起来**——单位、物品、任务、技能的 id 几乎都带点。

```
map.name.zh                                → "第 1 区"
defs.units."unit.guard".stats.hp           → 70
entities.units."u.a1.guard-1".level        → 2
quests.quests."q.area-0".name.zh           → "第 1 区"
triggers.triggers.0.actions.0.quest        → 触发器是数组，按下标改
```

整份文件不能删；`map`、`terrain`、`entities`、`defs` 不能整体替换，只能改里面的字段。地图没有某个剧情文件时，`wdw_story` 的 `set` 会自动建一份空的。

## 文件与要点

| 文件 | schema | 内容 |
| --- | --- | --- |
| `map.json` | `wdw-map@1` | `id`、`name{zh,en}`、`size{w,h}`、`seed`、`party{max,heroes[]}`、`spawns[{id,x,y}]`、`rules{win,lose}`、`env{palette,music?}` |
| `terrain.json` | `wdw-terrain@1` | `legend`（字符 → 瓦片名）、`ground[]`、`height[]`、`block[]`（`1` 挡路）、`deco[]`（纯装饰） |
| `entities.json` | `wdw-entities@1` | `units{id:{def,x,y,level?,tag?,mods?,dormant?,dialogue?}}`、`items{id:{def,x,y,count?}}`、`structures{id:{def,x,y,tag?}}`、`regions{id:{rect:[x0,y0,x1,y1]}}` |
| `defs/units.json` | — | `base` 继承；`stats{hp,atk,def,speed,range,attackInterval}`；`ai: none\|guard\|chase`；`faction: party\|hostile\|neutral`；`structure: true`；`skills[]` |
| `defs/skills.json` | — | `cooldown`、`range`、`target: self\|unit\|aoe`、`radius?`、`effects[]` |
| `defs/items.json` | — | `type: consumable\|equipment\|quest`；`effects[]` 或 `equip{}` |
| `triggers/triggers.json` | `wdw-triggers@1` | `triggers[{id, event, when?, actions[]}]` |
| `story/quests.json` | `wdw-quests@1` | `quests{id:{name, text?, giver?, requires?, objectives[], rewards?}}` |
| `story/dialogues.json` | `wdw-dialogues@1` | `dialogues{id:{start?, nodes{nodeId:{speaker?, text, actions?, options?[{text, next?, actions?}]}}}}` |

- **规则**：`{kind:'kill',tag}`、`{kind:'reach',region}`、`{kind:'party-wiped'}`、`{kind:'all-of'|'any-of', of:[...]}`。
- **效果**：`{kind:'damage',amount,scalePpm?}`、`{kind:'heal',amount}`、`{kind:'buff',buff:'slow'|'fortify',ticks}`。
- **触发器事件**（每个只触发一次）：`start`、`kill{tag}`、`reach{region}`、`pickup{item}`、`quest{quest,state}`。
- **触发器条件**：`quest{quest,state}`、`flag{flag,value?}`、`dead{tag}`、`alive{tag}`。
- **触发器动作**：`spawn{tag}`、`remove{tag}`、`flag{flag,value}`、`quest{quest,state:'active'|'done'}`、`dialogue{dialogue}`、`give{item,count?}`。
- **任务目标**：`kill{tag}`、`reach{region}`、`pickup{item}`、`talk{dialogue}`。任务状态 `locked → active → done`，`requires` 里的任务必须先 `done`。
- **对话**：没有 `next` 的选项结束对话；进入节点时执行节点的 `actions`，选选项时执行选项的 `actions`。

## 校验会拦下什么

- 走不到的地方：出生点、区域、单位、物品。
- 引用了不存在的东西：单位定义、tag、任务、对话、物品、说话人、奖励。
- 互相唤醒的触发器（死循环）。
- 数值越界。
- 尺寸对不上、瓦片字符不在 legend 里、单位站在挡路的瓦片上、建筑用了非结构定义或站在挡路瓦片上。

## 数值基线

模板用的量级，改地图时照这个范围走：

| 难度 | 潮泥 hp/atk | 守卫 hp/atk | Boss hp/atk | 每区守卫 | 每区药水 |
| --- | --- | --- | --- | --- | --- |
| easy | 24 / 4 | 55 / 8 | 140 / 12 | 2 | 3 |
| normal | 30 / 5 | 70 / 10 | 180 / 14 | 3 | 2 |
| hard | 36 / 6 | 85 / 12 | 220 / 16 | 3 | 3 |

- **英雄**：hp 150、atk 12、def 3、speed 4、range 1、attackInterval 14。
- **等级**：每级 +10% 生命和攻击；守卫 1-3 级，Boss 2-3 级。
- **校验硬边界**：hp 1..5000、atk 0..500、def 0..200、speed 0..12、range 0..8、attackInterval 1..200、cooldown 0..2000、radius 0..8、amount 0..1000、scalePpm 0..100000、ticks 1..2000、count 1..99、level 1..20。
- **多个 Boss**：按 `1 / n^0.75` 削单体，三个 Boss 加起来略强于一个，不是三倍。
- **Boss 房**：守卫最多 2 个，每多一个 Boss 多放一瓶药水，Boss 之间隔 5 格以上，否则会被同时拉进战斗。

## 关卡节奏

- 一间房 9×15，房间之间一道墙，墙中间一行是门；门上放闸门建筑，清完本区守卫后由触发器移除。
- 每区 2-3 个守卫、2-3 瓶药水，第一区再放一件装备。
- 第一区放最弱的敌人，之后每区升一级。
- 一句话需求换算：`areas` 2-3 + 1 个 Boss ≈ 短图；`areas` 4-5 + 2-3 个 Boss ≈ 中长图；`areas` 6 + 3 个 Boss 是上限。
- `wdw_playtest` 的秒数是**机器人**的时间，它不探索、不聊天，只用来比较两张图的相对长短，不要当成真人时长报给用户。

## 剧情结构模板

1. **引导**：向导放在出生点附近，`dialogue` 指向 `d.intro`。开场对话给一件消耗品，`t.start` 把第一个任务设为 `active`。
2. **推进**：每区一个任务，目标 `kill` 本区守卫的 tag；任务 `done` 时触发器移除对应闸门并激活下一区任务。
3. **结局**：`q.boss` 目标 `kill` 所有 Boss tag，`map.rules.win` 用 `all-of` 覆盖这些 tag。

- 任务名和说明用玩家看得懂的话（「夺回灯油」），不要用 `q.area-0` 这种 id。
- 每个任务都要有 `name` 和 `text`，中英文都写。
- 对话树最多三层；给东西的选项把 `give` 放在选项的 `actions` 上。
- 一张图一条主线。支线最多两条，并且不能挡主线（不要让主线任务 `requires` 支线）。

## 常见改法

- **太难**：降一档 `difficulty`，或减少每区守卫，或加药水。
- **太简单**：升 `difficulty`，或提高守卫的 `level`。
- **试玩卡住**：多半是目标 tag 没有单位携带、闸门没被移除、区域走不到。看 `stuck.reason` 定位。
- **换主题**：重建时换 `theme`，或只改 `terrain.legend` 的瓦片名。

## 交付前

- `validate` 没有 problem。
- `playtest` 的 `winnable` 是 `true`。
- 用一两句话告诉用户：地图 id、规模（几区几个 Boss）、机器人通关秒数，以及哪些是模板给的、哪些是你改的。

工具结果里的缩略图和「试玩」按钮由界面自己画，不要自己拼图片。
