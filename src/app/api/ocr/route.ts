import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { LLMClient, Config, HeaderUtils } from "coze-coding-dev-sdk";

import { filterOcrWords } from "@/lib/word-filter";

export const runtime = "nodejs";
export const maxDuration = 180;

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const OCR_MODEL = "doubao-seed-2-0-lite";

interface OcrImageVariants {
  originalDataUrl: string;
  enhancedDataUrl: string;
}

function extractWords(content: string): string[] {
  try {
    const jsonMatch =
      content.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/)?.[1] ??
      content.match(/\{[^{}]*"words"[^{}]*\}/)?.[0];

    if (jsonMatch) {
      const parsed: unknown = JSON.parse(jsonMatch);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "words" in parsed &&
        Array.isArray((parsed as { words: unknown }).words)
      ) {
        return (parsed as { words: unknown[] }).words.filter(
          (word): word is string => typeof word === "string" && word.trim().length > 0,
        );
      }
    }
  } catch {
    // Fall through to a line-oriented response if the model did not return valid JSON.
  }

  return content
    .split(/[\n,，]/)
    .map((line) => line.trim())
    .filter(Boolean);
}

async function prepareImageVariants(buffer: Buffer): Promise<OcrImageVariants> {
  // Keep one colour-preserving view so contrast enhancement cannot become the only
  // source of truth. Both views share EXIF orientation and bounded dimensions.
  const base = sharp(buffer, { failOn: "error" }).rotate().resize({
    width: 1800,
    height: 1800,
    fit: "inside",
    withoutEnlargement: false,
  });

  const original = await base
    .clone()
    .flatten({ background: "#ffffff" })
    .extend({ top: 32, bottom: 32, left: 32, right: 32, background: "#ffffff" })
    .png({ compressionLevel: 6 })
    .toBuffer();

  const stats = await base.clone().stats();
  const meanBrightness =
    stats.channels.slice(0, 3).reduce((sum, channel) => sum + channel.mean, 0) /
    Math.max(1, stats.channels.slice(0, 3).length);

  let enhancedPipeline = base.clone().grayscale().normalize().sharpen({ sigma: 0.8 });
  if (meanBrightness < 127) {
    // Dark-background / light-text photos need dark text on a light background.
    enhancedPipeline = enhancedPipeline.negate();
  }

  const enhanced = await enhancedPipeline
    .extend({ top: 32, bottom: 32, left: 32, right: 32, background: "#ffffff" })
    .png({ compressionLevel: 6 })
    .toBuffer();

  return {
    originalDataUrl: `data:image/png;base64,${original.toString("base64")}`,
    enhancedDataUrl: `data:image/png;base64,${enhanced.toString("base64")}`,
  };
}

const EXTRACT_PROMPT = `你是严格的英语单词表 OCR 引擎。请交叉对照两张同内容图片：第一张保留原始色调，第二张做了灰度、对比度和锐化增强。增强图损失的信息以原图为准。

请逐行、逐栏读取图片中实际印刷或手写的英语单词和常见英语短语；如果图片旋转，先在校正方向后读取。

准确性优先于数量：
1. 只输出能清楚辨认、且能确认是真实英语单词或常见短语的条目；模糊、残缺或不确定的条目直接跳过，绝不猜测、补全或自动纠正。
2. 不输出序号、页码、题号、年份、数字、单位、音标、词性、中文、拼音、翻译、网址、水印、随机字母或无意义字母组合。
3. 忽略页眉页脚、单元或课次标题、练习说明等非词表内容；不把其他语言翻译成英语，不添加图片中不存在的词。
4. 多栏或表格按栏阅读，不跨栏拼接，不把几个词强行合并。常见短语保留空格，连字符和撇号按图片保留。
5. 最多输出 80 个最清晰的条目，每个候选占一个数组元素。

只返回 JSON 对象，不要输出解释或 Markdown：{"words":["apple","good morning"]}`;

const REVIEW_PROMPT = `你是英语单词表 OCR 的复核员，专门负责"找漏"。请交叉对照两张同内容图片：第一张保留原始色调，第二张做了灰度、对比度和锐化增强。增强图损失的信息以原图为准。

假设上一次识别已经漏掉了一些词，请你独立地重新逐行、逐栏扫描整张图片，特别注意：
1. 多栏排版中最右一栏、每栏的最后一行、页面边缘和角落——这些是漏词高发区。
2. 被手写笔迹、反光、阴影部分遮挡但仍能辨认的印刷词。
3. 较淡、较小或靠近图片边界的文字。

输出规则：
1. 输出你能在图片中确认的、全部真实英语单词和常见短语，宁多勿漏，但绝不猜测或补全残缺到无法辨认的内容。
2. 不输出序号、页码、数字、音标、词性、中文、翻译、网址、随机字母组合。
3. 忽略页眉页脚、单元或课次标题；多栏按栏阅读，不跨栏拼接。
4. 最多输出 80 个条目，每个占一个数组元素。

只返回 JSON 对象，不要输出解释或 Markdown：{"words":["apple","good morning"]}`;

interface PerspectiveResult {
  words: string[];
}

async function extractWordsOnce(
  client: LLMClient,
  variants: OcrImageVariants,
  prompt: string,
): Promise<PerspectiveResult | null> {
  try {
    const response = await client.invoke(
      [
        {
          role: "user",
          content: [
            { type: "text", text: "第一张：保留原始色调的图像。" },
            { type: "image_url", image_url: { url: variants.originalDataUrl } },
            { type: "text", text: "第二张：灰度、对比度与锐化增强图像。" },
            { type: "image_url", image_url: { url: variants.enhancedDataUrl } },
            { type: "text", text: prompt },
          ],
        },
      ],
      { model: OCR_MODEL, temperature: 0 },
    );
    const filtered = filterOcrWords(extractWords(response.content));
    return { words: filtered.words };
  } catch (error) {
    console.error("OCR perspective failed:", error);
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const image = formData.get("image") as File | null;

    if (!image) {
      return NextResponse.json({ error: "请上传图片" }, { status: 400 });
    }

    if (!ALLOWED_TYPES.includes(image.type)) {
      return NextResponse.json({ error: "只支持 JPG、PNG、WebP 格式" }, { status: 400 });
    }

    if (image.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "图片不能超过 10MB" }, { status: 400 });
    }

    const buffer = Buffer.from(await image.arrayBuffer());
    const variants = await prepareImageVariants(buffer);
    const headers = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const client = new LLMClient(config, headers);

    // 双视角并行：提取视角 + 复核视角（找漏导向）独立识别同一张图。
    const [extractResult, reviewResult] = await Promise.all([
      extractWordsOnce(client, variants, EXTRACT_PROMPT),
      extractWordsOnce(client, variants, REVIEW_PROMPT),
    ]);

    if (!extractResult && !reviewResult) {
      return NextResponse.json({ error: "识别失败，请重试" }, { status: 500 });
    }

    // 单视角失败时自动降级：以成功方为准，无待确认词。
    if (!extractResult || !reviewResult) {
      const fallback = (extractResult ?? reviewResult)!;
      if (fallback.words.length === 0) {
        return NextResponse.json({ error: "没有识别到单词，请换一张更清晰的图片" }, { status: 422 });
      }
      return NextResponse.json(
        { words: fallback.words, uncertain: [] },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    // 双视角合并：两视角都命中 → words；仅单视角命中（已过词典校验）→ uncertain。
    const reviewSet = new Set(reviewResult.words);
    const extractSet = new Set(extractResult.words);
    const words = extractResult.words.filter((word) => reviewSet.has(word));
    const confirmedSet = new Set(words);
    const uncertain = [
      ...extractResult.words.filter((word) => !reviewSet.has(word)),
      ...reviewResult.words.filter((word) => !extractSet.has(word)),
    ]
      .filter((word) => !confirmedSet.has(word))
      .slice(0, 40);

    if (words.length === 0 && uncertain.length === 0) {
      return NextResponse.json({ error: "没有识别到单词，请换一张更清晰的图片" }, { status: 422 });
    }

    return NextResponse.json(
      { words, uncertain },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("OCR error:", error);
    return NextResponse.json({ error: "识别失败，请重试" }, { status: 500 });
  }
}
