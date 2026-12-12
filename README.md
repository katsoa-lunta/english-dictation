# 英语听写 English Dictation

面向中小学生的英语单词听写练习应用。上传单词表照片，OCR 识别出单词列表，逐个 TTS 播放发音，用户拼写并即时判对错，最后展示成绩单与错词本。自带 45 本教材词书（2.3 万词），不拍照也能直接选词练。

## 核心功能

---

## 它解决什么问题

家长给孩子听写单词时，通常要自己念、自己批改，念错音、批改漏都是常事。这个工具把「念词 + 判卷 + 记错词」三件事交给程序：

1. 家长拍一张单词表照片（课本、试卷、手写笔记、屏幕截图都行）
2. 模型识别出英文单词列表，可手动增删改
3. 点播放听发音，孩子在输入框拼写，回车即时判对错（答错才揭晓正确拼写，不作弊）
4. 全部答完后出正确率、鼓励语和错词清单
5. 一键进入「错词复习」，只练答错的那几个词

## 核心特性

- **OCR 识词**：多模态模型双视角复核（提取视角 + 找漏视角并行识别，双命中才收录）；Sharp 生成原色图与增强图双视图交叉对照；本地约 27.5 万词英语词典 + 结构规则双重过滤，自动拦截序号、页码、网址与乱码；仅单视角命中的可疑词进「待确认区」由用户一键决定，不直接丢弃（上限 80 词，图片上限 10MB）
- **可编辑词表**：识别结果支持逐个删除、手动追加、整段粘贴批量导入
- **内置词库**：45 本教材词书、2.3 万词条（人教/外研社/北师大版小初高各册 + 中高考考纲 + 四六级），含音标与中文释义；按分类浏览词书、预览词条，整本载入或随机抽 20/50 词；`public/wordbooks/` 静态文件按需加载
- **四层 TTS 频率控制**：内存 LRU 缓存（300 条）→ 并发请求去重 → 每 IP 每分钟 30 次滑动窗口限流 → 单词白名单校验，避免上游被反复调用
- **发音体验**：三档语速（慢速 -20 / 标准 0 / 快速 30），换档自动重播当前词；前端 700ms 节流 + 下一词预取，连续听写不卡顿
- **即时判卷**：忽略大小写与首尾空格，答错后展示正确拼写并记入错词本
- **错词复习队列**：只重练错词，可以反复刷到全对
- **移动端优先**：单列 `max-w-md`，主操作触控目标 ≥ 48px，底部主操作区拇指可达

## 技术栈

Next.js 16 + React 19 + TypeScript 5 + Tailwind CSS 4 + shadcn/ui + Motion

## 目录结构

```
src/
├── app/
│   ├── page.tsx                 # 首页，挂载 DictationApp
│   ├── layout.tsx               # 根布局、字体与元信息
│   ├── globals.css              # 设计 token（纸面/墨色/琥珀黄…）
│   └── api/
│       ├── ocr/route.ts         # 图片 → 单词列表（多模态 LLM，双视角复核）
│       └── tts/route.ts         # 单词 + 语速 → 音频地址（缓存/去重/限流）
├── components/
│   ├── dictation-app.tsx        # 阶段状态机：upload → practice → result
│   ├── upload-stage.tsx         # 拍照/拖拽上传、识别结果编辑、待确认区
│   ├── wordbook-picker.tsx      # 内置词库选择器（分类/词书/预览/抽词）
│   ├── practice-stage.tsx       # 听写练习：自动播放、拼写判定、语速调节
│   ├── result-stage.tsx         # 成绩单（环形进度）、错词本、复习入口
│   └── font-preload.tsx         # 字体预加载
├── hooks/
│   ├── use-tts-player.ts        # 音频播放器：缓存 + 节流 + 预取
│   └── use-mobile.ts            # 响应式断点
├── lib/
│   ├── types.ts                 # 共享类型 + sanitizeWord 入参校验
│   ├── word-filter.ts           # OCR 词典过滤（27.5 万词 + 课本词补充表）
│   ├── wordbooks.ts             # 内置词库按需加载器（script 注入 + 缓存）
│   ├── english-words.json       # 英语词典数据
│   └── utils.ts                 # cn() 等工具函数
└── server.ts                    # 生产服务器入口（tsup 打包为 dist/server.js）
public/wordbooks/                # 内置词库数据（index.js 索引 + 45 本词书 .js）
scripts/                         # 各平台的 prepare / dev / build / start / validate 脚本
assets/                          # 需求文档
DESIGN.md                        # 设计规范（色彩、字体、动效、禁忌）
AGENTS.md                        # 项目上下文与集成约束
```

## 快速开始

需要 Node.js 20+ 与 pnpm 9+。

```bash
pnpm install
pnpm dev
```

访问 http://localhost:5000

## 规则测试

```bash
pnpm lint        # ESLint（带缓存）
pnpm lint:build  # ESLint（生产构建口径，validate 会跑到）
pnpm lint:style  # Stylelint
pnpm ts-check    # TypeScript 类型检查
pnpm validate    # 类型 + ESLint + Stylelint 一起跑
pnpm exec tsx --test src/lib/word-filter.test.ts  # OCR 词典过滤规则单测
```

测试覆盖数字与字母数字混合拦截、乱码过滤、真实单词与短语保留、重复项去重等场景。

## 构建

```bash
pnpm build
```

## 部署

支持 Coze Coding 一键部署，或使用 `scripts/start.sh` 启动生产服务器。

## 词典数据

`src/lib/english-words.json` 来源于 `an-array-of-english-words`（MIT），许可证见 `src/lib/english-words.LICENSE.txt`。另补充了常见教材姓名、缩写和缩写形式。

内置词库（`public/wordbooks/`）整理自 [kajweb/dict](https://github.com/kajweb/dict) 开源词库：人教版小学 8 册 / 初中 5 册 / 高中 11 册、外研社版初中 6 册、北师大版高中 11 册、中考与高考考纲词汇、CET4/6，共 45 本 23,184 词条，保留单词、音标与首个中文释义。

TTS 请求格式：

```json
{ "word": "apple", "rate": 0 }
```

`rate` 取值 -50～100（UI 提供三档：慢速 -20 / 标准 0 / 快速 30），发音人固定 `zh_female_vv_uranus_bigtts`（中英双语）。

响应：

```json
{ "audioUri": "https://...", "cached": true }
```

## 设计说明

完整规范见 [DESIGN.md](./DESIGN.md)，几个关键决定：

- **意象锚点是「摊开的听写本」**，所以底色是 `#FBF7EE` 暖米白而非纯白，正文用 `#2E2A24` 暖黑而非纯黑
- **对错不用纯红纯绿**：正确是叶绿 `#4F9D69`，错误是赭红 `#D96C57`（红笔订正色），避免刺眼
- **一页只做一件事**：上传 → 听写 → 结果，三个阶段不混排
- **听写过程中绝不显示单词拼写**，答错后才揭晓

## License

MIT

---

## 相关项目

[English-dictation-web](https://github.com/katsoa-lunta/English-dictation-web)：纯前端单文件版（Tesseract.js OCR + 系统语音），无需部署、打开网页即用，[在线体验](https://katsoa-lunta.github.io/English-dictation-web/)。本仓库（Next.js 版）提供多模态 LLM OCR 与云端 TTS，识别与发音质量更高，需要 Coze 运行时。两版单词校验口径一致：均允许连字符/撇号/空格短语（OCR 识别结果仍按 2–20 纯字母过滤）。两版均内置同一套 45 本词书。
