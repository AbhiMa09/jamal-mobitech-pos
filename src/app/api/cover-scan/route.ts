import { NextRequest, NextResponse } from "next/server";
import coverInventory from "@/data/coverInventory.json";

const VALID_TAGS = Object.keys(coverInventory.visual_cutout_lookup).filter(
  (tag) => tag !== "non_cover_slot"
);

export async function POST(req: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      fallback: true,
      cutoutTag: null,
      message:
        "No GEMINI_API_KEY configured. Tap the matching camera cutout shape below.",
    });
  }

  try {
    const body = (await req.json()) as { imageBase64?: string; mimeType?: string };
    const imageBase64 = body?.imageBase64?.replace(/^data:image\/\w+;base64,/, "");
    if (!imageBase64) {
      return NextResponse.json(
        { error: "Missing imageBase64 payload" },
        { status: 400 }
      );
    }

    const prompt = [
      "You are a smartphone back-camera cutout classifier for a mobile cover shop.",
      "Look at the back of the phone in this image and classify its camera module into EXACTLY ONE of these tags:",
      VALID_TAGS.map((t) => {
        const desc =
          (coverInventory.visual_cutout_lookup as Record<string, { description: string }>)[t]
            ?.description || t;
        return `- ${t}: ${desc}`;
      }).join("\n"),
      'Respond with ONLY valid JSON: {"cutoutTag":"<tag>","confidence":"high|medium|low","reason":"short 1-line note"}',
    ].join("\n");

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: body.mimeType || "image/jpeg",
                    data: imageBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      return NextResponse.json({
        fallback: true,
        cutoutTag: null,
        message: "Vision classifier unavailable. Select cutout shape manually.",
      });
    }

    const data = (await geminiRes.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const parsed = JSON.parse(rawText) as {
      cutoutTag?: string;
      confidence?: string;
      reason?: string;
    };

    const matchedTag = VALID_TAGS.includes(parsed.cutoutTag || "")
      ? parsed.cutoutTag
      : null;

    return NextResponse.json({
      fallback: !matchedTag,
      cutoutTag: matchedTag,
      confidence: parsed.confidence || "medium",
      reason: parsed.reason || "",
    });
  } catch {
    return NextResponse.json({
      fallback: true,
      cutoutTag: null,
      message: "Could not classify image. Tap the matching cutout shape below.",
    });
  }
}
