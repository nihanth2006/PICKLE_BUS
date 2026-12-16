import { GoogleGenAI } from "npm:@google/genai@^3.7.0";
import {
  handleCors,
  jsonResponse,
  normalizeSecretEnvValue,
  parseJsonBody,
  requireApprovedManufacturerOrAdmin,
} from "../_shared/newSupabaseAuth.ts";

const NOTEBOOK_PDF_BUCKET = "notebook-digitization-pdfs";
const ALLOWED_OCR_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
]);

function parseGeminiJsonOutput(rawText: string): Record<string, any> | null {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, "").replace(/\s/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const OCR_JSON_SCHEMA = {
  type: "object",
  properties: {
    registerTitle: {
      type: "string",
      description: "Detected sheet heading or register title, e.g. Sales Register.",
    },
    detectedColumns: {
      type: "array",
      items: { type: "string" },
      description: "Ordered list of column headers detected in the notebook.",
    },
    reportedTotalQty: {
      type: "string",
      description: "Handwritten footer total quantity text if visible, else empty string.",
    },
    reportedTotalSales: {
      type: "string",
      description: "Handwritten footer total sales text if visible, else empty string.",
    },
    notes: {
      type: "string",
      description: "Brief observations on legibility, two-page spread, or handwritten bottom notes.",
    },
    entries: {
      type: "array",
      items: {
        type: "object",
        properties: {
          serialNo: { type: "string" },
          date: { type: "string" },
          month: { type: "string" },
          productName: { type: "string" },
          quantity: { type: "number" },
          unit: { type: "string" },
          unitPrice: { type: "number" },
          totalAmount: { type: "number" },
          customerName: { type: "string" },
          remarks: { type: "string" },
          confidence: { type: "string" },
          extraFields: {
            type: "array",
            items: {
              type: "object",
              properties: {
                label: { type: "string" },
                value: { type: "string" },
              },
              required: ["label", "value"],
            },
          },
        },
        required: [
          "productName",
          "quantity",
          "unit",
          "unitPrice",
          "totalAmount",
          "customerName",
          "confidence",
        ],
      },
    },
  },
  required: ["detectedColumns", "entries"],
};

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  // Strictly enforce authenticated approved Manufacturer or Super Admin
  const auth = await requireApprovedManufacturerOrAdmin(req);
  if (!auth.ok) return auth.response;

  const { supabaseAdmin, user } = auth;
  const body = await parseJsonBody<Record<string, any>>(req);
  const action = String(body.action ?? "notebook_ocr").trim().toLowerCase();

  try {
    // 1. Gemini Vision / Document OCR (handles both images AND single-page PDFs natively without Ghostscript)
    if (action === "notebook_ocr") {
      const apiKey = normalizeSecretEnvValue(Deno.env.get("GEMINI_API_KEY"));
      if (!apiKey) {
        return jsonResponse(
          {
            ok: false,
            code: "GEMINI_KEY_MISSING",
            error:
              "Gemini API key (GEMINI_API_KEY) is not configured in Supabase Edge Function Secrets.",
          },
          503
        );
      }

      const rawBase64 = typeof body.base64Data === "string" ? body.base64Data.trim() : "";
      const rawMime = typeof body.mimeType === "string" ? body.mimeType.trim().toLowerCase() : "";
      const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "notebook-page";

      if (!rawBase64) {
        return jsonResponse(
          { ok: false, error: "Uploaded notebook image or PDF payload is empty." },
          400
        );
      }

      const normalizedMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
      if (!ALLOWED_OCR_MIME_TYPES.has(normalizedMime)) {
        return jsonResponse(
          {
            ok: false,
            error: `Unsupported file type (${rawMime || "unknown"}). Upload PNG, JPG, WEBP, HEIC, or PDF.`,
          },
          400
        );
      }

      const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/, "");
      if (cleanBase64.length > 14 * 1024 * 1024) {
        return jsonResponse({ ok: false, error: "File exceeds 10 MB upload limit." }, 413);
      }

      const ocrPrompt =
        "Carefully examine every page and table in this handwritten pickle sales register or notebook image/PDF. " +
        "Auto-detect all ledger columns (such as S.No, Date, Month, Pickle Name, Qty, Unit, Price/Rate, Amount, Customer/Account, Remarks, or any additional columns). " +
        "Extract every line item row across left and right pages in order. Normalize numeric quantities, unit prices, and amounts accurately (remove currency symbols and commas in numeric fields). " +
        "If there are extra columns not covered by the standard fields, include them in extraFields. " +
        "Also extract any handwritten summary footer totals (such as Total Qty and Total Sales). Mark unclear rows as Medium or Low confidence.";

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });

      const mediaPart =
        normalizedMime === "application/pdf"
          ? { type: "document" as const, data: cleanBase64, mime_type: "application/pdf" }
          : { type: "image" as const, data: cleanBase64, mime_type: normalizedMime };

      let interaction: any = null;
      let lastErr: any = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          interaction = await ai.interactions.create({
            model: "gemini-4-hydrogen",
            store: false,
            system_instruction:
              "You are an accurate accounting OCR specialist digitizing handwritten Indian pickle manufacturing & wholesale sales notebooks into structured JSON.",
            input: [mediaPart, { type: "text", text: ocrPrompt }],
            generation_config: { thinking_level: "low" },
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: OCR_JSON_SCHEMA,
            },
          });
          lastErr = null;
          break;
        } catch (geminiErr: any) {
          lastErr = geminiErr;
          const errStatus = Number(geminiErr?.status) || 0;
          const errText = String(geminiErr?.message || "");
          const isTransient =
            errStatus === 503 ||
            errStatus === 429 ||
            errText.includes("UNAVAILABLE") ||
            errText.includes("RESOURCE_EXHAUSTED");
          if (!isTransient || attempt === 2) break;
          await new Promise((r) => setTimeout(r, 750 * (attempt + 1)));
        }
      }

      if (lastErr) {
        const status = Number(lastErr?.status) || 500;
        const msg = String(lastErr?.message || "Gemini Vision OCR extraction failed.");
        if (status === 429 || msg.includes("RESOURCE_EXHAUSTED")) {
          return jsonResponse(
            { ok: false, error: "Gemini OCR rate limit reached. Please wait a few seconds and try again." },
            429
          );
        }
        return jsonResponse({ ok: false, error: msg }, status >= 400 && status < 500 ? status : 500);
      }

      const textOutput = (interaction?.outputs ?? []).find((o: any) => o.type === "text");
      const rawText = String(textOutput?.text ?? "{}").trim();
      const parsed = parseGeminiJsonOutput(rawText);
      if (!parsed) {
        return jsonResponse(
          { ok: false, error: "Gemini returned an unreadable OCR payload. Please retry." },
          500
        );
      }

      const entries = Array.isArray(parsed.entries)
        ? parsed.entries.map((row: any, idx: number) => {
            const qty = Math.max(0, Number(row?.quantity) || 0);
            const rate = Math.max(0, Number(row?.unitPrice) || 0);
            const rawTotal = Number(row?.totalAmount);
            const total =
              !Number.isNaN(rawTotal) && rawTotal >= 0
                ? rawTotal
                : Math.round(qty * rate * 100) / 100;
            const conf =
              row?.confidence === "Low" || row?.confidence === "Medium"
                ? row.confidence
                : "High";
            return {
              id: `ocr-${Date.now()}-${idx + 1}`,
              serialNo: String(row?.serialNo ?? idx + 1),
              date: String(row?.date ?? ""),
              month: String(row?.month ?? ""),
              productName: String(row?.productName ?? "Pickle Item").trim() || "Pickle Item",
              quantity: qty,
              unit: String(row?.unit ?? "kg").trim() || "kg",
              unitPrice: rate,
              totalAmount: total,
              customerName:
                String(row?.customerName ?? "Walk-in / Account").trim() || "Walk-in / Account",
              remarks: String(row?.remarks ?? "").trim(),
              confidence: conf,
              extraFields: Array.isArray(row?.extraFields)
                ? row.extraFields
                    .filter((ef: any) => ef && typeof ef.label === "string")
                    .map((ef: any) => ({
                      label: String(ef.label).trim(),
                      value: String(ef.value ?? "").trim(),
                    }))
                : [],
            };
          })
        : [];

      return jsonResponse({
        ok: true,
        fileName,
        registerTitle: String(parsed?.registerTitle ?? "Handwritten Sales Register").trim(),
        detectedColumns: Array.isArray(parsed?.detectedColumns)
          ? parsed.detectedColumns.map((c: any) => String(c))
          : [
              "S.No",
              "Date",
              "Month",
              "Pickle Name",
              "Qty",
              "Unit",
              "Price (₹)",
              "Amount (₹)",
              "Customer/Account",
            ],
        reportedTotalQty: String(parsed?.reportedTotalQty ?? "").trim(),
        reportedTotalSales: String(parsed?.reportedTotalSales ?? "").trim(),
        notes: String(parsed?.notes ?? "").trim(),
        entries,
      });
    }

    // 2. Create PDF Session & Upload PDF to private Supabase Storage
    if (action === "create_pdf_session") {
      const rawFileName = String(body.fileName ?? "notebook.pdf").trim();
      const totalPages = Math.min(200, Math.max(1, Math.round(Number(body.totalPages ?? 1) || 1)));
      const base64Pdf = typeof body.base64Pdf === "string" ? body.base64Pdf.trim() : "";

      if (!base64Pdf) {
        return jsonResponse({ ok: false, error: "PDF file payload is required." }, 400);
      }

      const pdfBytes = base64ToUint8Array(base64Pdf);
      if (pdfBytes.length < 5 || pdfBytes.length > 25 * 1024 * 1024) {
        return jsonResponse(
          { ok: false, error: "PDF file must be between 5 bytes and 25 MB." },
          400
        );
      }
      const isPdfSignature =
        pdfBytes[0] === 0x25 &&
        pdfBytes[1] === 0x50 &&
        pdfBytes[2] === 0x44 &&
        pdfBytes[3] === 0x46 &&
        pdfBytes[4] === 0x2d;
      if (!isPdfSignature) {
        return jsonResponse(
          { ok: false, error: "Uploaded file is not a valid PDF document." },
          400
        );
      }

      const sessionId = `nbpdf-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
      const safeName =
        rawFileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "notebook.pdf";
      const storagePath = `${user.id}/${sessionId}/${safeName}`;

      // Ensure private bucket exists
      try {
        const { data: buckets } = await supabaseAdmin.storage.listBuckets();
        const exists = (buckets ?? []).some(
          (b: any) => b.id === NOTEBOOK_PDF_BUCKET || b.name === NOTEBOOK_PDF_BUCKET
        );
        if (!exists) {
          await supabaseAdmin.storage.createBucket(NOTEBOOK_PDF_BUCKET, {
            public: false,
            fileSizeLimit: 25 * 1024 * 1024,
            allowedMimeTypes: ["application/pdf"],
          });
        }
      } catch {
        // Non-fatal if bucket already provisioned
      }

      let uploadedPath: string | null = null;
      const upRes = await supabaseAdmin.storage
        .from(NOTEBOOK_PDF_BUCKET)
        .upload(storagePath, pdfBytes, {
          contentType: "application/pdf",
          upsert: false,
        });
      if (!upRes.error) {
        uploadedPath = storagePath;
      }

      const nowIso = new Date().toISOString();
      const insRes = await supabaseAdmin.from("new_notebook_pdf_sessions").insert({
        id: sessionId,
        manufacturer_user_id: user.id,
        source_file_name: safeName,
        storage_path: uploadedPath,
        file_size_bytes: pdfBytes.length,
        total_pages: totalPages,
        completed_pages: 0,
        failed_pages: 0,
        extracted_record_count: 0,
        review_required_count: 0,
        processing_status: "processing",
        page_results: [],
        created_at: nowIso,
        updated_at: nowIso,
      });

      return jsonResponse(
        {
          ok: true,
          sessionId,
          storagePath: uploadedPath,
          storedInSupabase: !insRes.error,
        },
        201
      );
    }

    // 3. Update PDF Extraction Session Progress
    if (action === "update_pdf_session") {
      const sessionId = String(body.sessionId ?? "").trim();
      if (!sessionId) {
        return jsonResponse({ ok: true, persisted: false });
      }

      const allowedStatus = new Set([
        "queued",
        "processing",
        "completed",
        "completed_with_errors",
        "failed",
      ]);
      const status = allowedStatus.has(String(body.processingStatus))
        ? String(body.processingStatus)
        : "processing";

      const updRes = await supabaseAdmin
        .from("new_notebook_pdf_sessions")
        .update({
          completed_pages: Math.max(0, Number(body.completedPages) || 0),
          failed_pages: Math.max(0, Number(body.failedPages) || 0),
          extracted_record_count: Math.max(0, Number(body.extractedRecordCount) || 0),
          review_required_count: Math.max(0, Number(body.reviewRequiredCount) || 0),
          processing_status: status,
          page_results: Array.isArray(body.pageResults) ? body.pageResults : [],
          linked_digitization_id: body.linkedDigitizationId
            ? String(body.linkedDigitizationId)
            : null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", sessionId)
        .eq("manufacturer_user_id", user.id);

      return jsonResponse({ ok: true, persisted: !updRes.error });
    }

    return jsonResponse({ ok: false, error: `Unsupported action: ${action}` }, 400);
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Notebook tool operation failed." },
      500
    );
  }
});
