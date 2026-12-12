import { GoogleGenAI, Type } from '@google/genai';
import type { ExtractedRecallData } from '../types.ts';
import { cosineSimilarity } from './matchingEngine.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Configure it in Settings > Secrets to extract recall documents with Gemini.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function extractRecallNoticeWithGemini(params: {
  textContent?: string;
  fileBuffer?: Buffer;
  mimeType?: string;
  filename: string;
}): Promise<ExtractedRecallData> {
  const ai = getGeminiClient();

  const systemInstruction = `You are a strict forensic product recall extraction analyst.
Extract structured product recall fields from the provided document.
CRITICAL RULES:
1. NEVER invent, guess, or fabricate missing identifiers (SKU, GTIN, barcode, model number, batch numbers, dates).
2. If any field is absent or not explicitly stated in the source document, output "unknown" for string fields or [] for array fields, and list the field key in missingFields.
3. If a field has conflicting, partial, or ambiguous phrasing in the document (e.g., multiple product aliases or unclear lot date bounds), record it in ambiguousFields with an explanation.
4. Preserve leading zeros on all barcodes, GTINs, SKUs, and batch numbers.`;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  if (params.fileBuffer && params.mimeType === 'application/pdf') {
    parts.push({
      inlineData: {
        mimeType: 'application/pdf',
        data: params.fileBuffer.toString('base64'),
      },
    });
    parts.push({
      text: `Extract all structured recall notice attributes from attached file "${params.filename}".`,
    });
  } else {
    parts.push({
      text: `Source Document (${params.filename}):\n\n${params.textContent ?? ''}`,
    });
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          manufacturer: { type: Type.STRING },
          brand: { type: Type.STRING },
          productName: { type: Type.STRING },
          modelNumber: { type: Type.STRING },
          sku: { type: Type.STRING },
          barcodeOrGtin: { type: Type.STRING },
          batchNumbers: { type: Type.ARRAY, items: { type: Type.STRING } },
          manufacturingDates: { type: Type.STRING },
          expirationDates: { type: Type.STRING },
          recallAnnouncementDate: { type: Type.STRING },
          recallReason: { type: Type.STRING },
          affectedRegions: { type: Type.ARRAY, items: { type: Type.STRING } },
          recallConditions: { type: Type.STRING },
          recommendedActions: { type: Type.ARRAY, items: { type: Type.STRING } },
          packageSize: { type: Type.STRING },
          severity: { type: Type.STRING, description: 'One of: critical, high, moderate, low' },
          ambiguousFields: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                field: { type: Type.STRING },
                note: { type: Type.STRING },
              },
            },
          },
          missingFields: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
    },
  });

  const rawJson = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawJson) as Partial<ExtractedRecallData>;

  const safeString = (val: unknown) =>
    typeof val === 'string' && val.trim().length > 0 ? val.trim() : 'unknown';

  const severityVal = String(parsed.severity ?? 'high').toLowerCase();
  const severity: ExtractedRecallData['severity'] =
    severityVal === 'critical' || severityVal === 'high' || severityVal === 'moderate' || severityVal === 'low'
      ? severityVal
      : 'high';

  const result: ExtractedRecallData = {
    manufacturer: safeString(parsed.manufacturer),
    brand: safeString(parsed.brand),
    productName: safeString(parsed.productName),
    modelNumber: safeString(parsed.modelNumber),
    sku: safeString(parsed.sku),
    barcodeOrGtin: safeString(parsed.barcodeOrGtin),
    batchNumbers: Array.isArray(parsed.batchNumbers)
      ? parsed.batchNumbers.map(String).filter((s) => s.trim().length > 0 && s.toLowerCase() !== 'unknown')
      : [],
    manufacturingDates: safeString(parsed.manufacturingDates),
    expirationDates: safeString(parsed.expirationDates),
    recallAnnouncementDate: safeString(parsed.recallAnnouncementDate),
    recallReason: safeString(parsed.recallReason),
    affectedRegions: Array.isArray(parsed.affectedRegions)
      ? parsed.affectedRegions.map(String).filter((s) => s.trim().length > 0 && s.toLowerCase() !== 'unknown')
      : [],
    recallConditions: safeString(parsed.recallConditions),
    recommendedActions: Array.isArray(parsed.recommendedActions)
      ? parsed.recommendedActions.map(String).filter((s) => s.trim().length > 0 && s.toLowerCase() !== 'unknown')
      : [],
    packageSize: safeString(parsed.packageSize),
    severity,
    ambiguousFields: Array.isArray(parsed.ambiguousFields)
      ? parsed.ambiguousFields
          .filter((a) => a && typeof a.field === 'string')
          .map((a) => ({ field: String(a.field), note: String(a.note ?? '') }))
      : [],
    missingFields: Array.isArray(parsed.missingFields) ? parsed.missingFields.map(String) : [],
  };

  return result;
}

export async function computeSemanticSimilarityBatch(
  recallText: string,
  candidateTexts: string[]
): Promise<number[] | null> {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (candidateTexts.length === 0) return [];
  try {
    const ai = getGeminiClient();
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: [recallText, ...candidateTexts],
    });
    const embeddings = res.embeddings ?? [];
    if (embeddings.length !== candidateTexts.length + 1) return null;
    const baseVec = embeddings[0]?.values ?? [];
    return embeddings.slice(1).map((e) => cosineSimilarity(baseVec, e.values ?? []));
  } catch {
    return null;
  }
}
