"""
Extract Lambda
Triggered by: S3 ObjectCreated under documents/
Pipeline: Textract (OCR) or direct text read → Comprehend Medical (NER) → DynamoDB update
Supports: PDF, PNG, JPEG, TIFF (via Textract) and TXT/plain text (direct read)
"""
import json
import os
import boto3
from datetime import datetime, timezone

s3 = boto3.client("s3")
textract = boto3.client("textract")
comprehend_medical = boto3.client("comprehendmedical")
dynamodb = boto3.resource("dynamodb")

RAW_BUCKET = os.environ["RAW_BUCKET"]
PROCESSED_BUCKET = os.environ["PROCESSED_BUCKET"]
DOCUMENTS_TABLE = os.environ["DOCUMENTS_TABLE"]

TEXT_EXTENSIONS = {".txt", ".text", ".csv", ".md"}
TEXTRACT_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".tiff", ".tif"}


def lambda_handler(event, context):
    for record in event.get("Records", []):
        bucket = record["s3"]["bucket"]["name"]
        key = record["s3"]["object"]["key"]
        print(f"Processing: s3://{bucket}/{key}")
        try:
            process_document(bucket, key)
        except Exception as e:
            print(f"ERROR processing {key}: {e}")
            _update_status_by_key(key, "FAILED", error=str(e))
            raise


def process_document(bucket: str, key: str):
    # key format: documents/{patientId}/{documentId}/{fileName}
    parts = key.split("/")
    if len(parts) < 4:
        print(f"Unexpected key format: {key}")
        return

    patient_id = parts[1]
    document_id = parts[2]
    file_name = parts[3]
    ext = "." + file_name.rsplit(".", 1)[-1].lower() if "." in file_name else ""

    _update_status(document_id, patient_id, "EXTRACTING")

    # ── STEP 1: Extract raw text ──────────────────────────────────────────
    if ext in TEXT_EXTENSIONS:
        print(f"Direct text read for {ext} file...")
        obj = s3.get_object(Bucket=bucket, Key=key)
        raw_text = obj["Body"].read().decode("utf-8", errors="ignore")
        form_data = {}
    elif ext in TEXTRACT_EXTENSIONS:
        print(f"Running Textract for {ext} file...")
        textract_response = textract.detect_document_text(
            Document={"S3Object": {"Bucket": bucket, "Name": key}}
        )
        raw_text = " ".join(
            block["Text"]
            for block in textract_response.get("Blocks", [])
            if block["BlockType"] == "LINE"
        )
        # Form extraction for PDFs
        form_data = {}
        if ext == ".pdf":
            try:
                form_response = textract.analyze_document(
                    Document={"S3Object": {"Bucket": bucket, "Name": key}},
                    FeatureTypes=["FORMS", "TABLES"],
                )
                form_data = _extract_forms(form_response)
            except Exception as e:
                print(f"Form analysis skipped: {e}")
    else:
        # Try direct read as fallback
        print(f"Unknown extension {ext}, attempting direct text read...")
        try:
            obj = s3.get_object(Bucket=bucket, Key=key)
            raw_text = obj["Body"].read().decode("utf-8", errors="ignore")
            form_data = {}
        except Exception as e:
            raise ValueError(f"Unsupported file type: {ext}") from e

    print(f"Extracted {len(raw_text)} characters")

    # ── STEP 2: Comprehend Medical NER ───────────────────────────────────
    print("Running Comprehend Medical...")
    medical_entities = []
    icd10_codes = []
    rxnorm_codes = []

    for chunk in _chunk_text(raw_text, max_bytes=19000):
        if not chunk.strip():
            continue
        try:
            ner_resp = comprehend_medical.detect_entities_v2(Text=chunk)
            medical_entities.extend(ner_resp.get("Entities", []))
        except Exception as e:
            print(f"NER chunk failed: {e}")
        try:
            icd_resp = comprehend_medical.infer_icd10_cm(Text=chunk)
            icd10_codes.extend(icd_resp.get("Entities", []))
        except Exception as e:
            print(f"ICD10 inference failed: {e}")
        try:
            rx_resp = comprehend_medical.infer_rx_norm(Text=chunk)
            rxnorm_codes.extend(rx_resp.get("Entities", []))
        except Exception as e:
            print(f"RxNorm inference failed: {e}")

    # ── STEP 3: Structure entities ────────────────────────────────────────
    structured = _structure_entities(medical_entities, icd10_codes, rxnorm_codes)

    # ── STEP 4: Save to processed S3 ─────────────────────────────────────
    processed_key = f"processed/{patient_id}/{document_id}/extraction.json"
    s3.put_object(
        Bucket=PROCESSED_BUCKET,
        Key=processed_key,
        Body=json.dumps({
            "documentId": document_id,
            "patientId": patient_id,
            "rawText": raw_text,
            "formData": form_data,
            "entities": structured,
            "processedAt": datetime.now(timezone.utc).isoformat(),
        }, default=str),
        ContentType="application/json",
    )

    # ── STEP 5: Update DynamoDB ───────────────────────────────────────────
    _update_status(document_id, patient_id, "EXTRACTED", extra={
        "processedKey": processed_key,
        "extractedAt": datetime.now(timezone.utc).isoformat(),
        "entitySummary": {
            "medications": len(structured.get("medications", [])),
            "diagnoses": len(structured.get("diagnoses", [])),
            "procedures": len(structured.get("procedures", [])),
            "labValues": len(structured.get("labValues", [])),
        },
    })
    print(f"Extraction complete for document {document_id}")


def _structure_entities(entities, icd10, rxnorm):
    result = {"medications": [], "diagnoses": [], "procedures": [], "labValues": [], "anatomy": [], "other": []}
    for e in entities:
        cat = e.get("Category", "")
        text = e.get("Text", "")
        score = round(e.get("Score", 0), 3)
        traits = [t["Name"] for t in e.get("Traits", [])]
        attrs = {a["Type"]: a["Text"] for a in e.get("Attributes", [])}
        item = {"text": text, "score": score, "traits": traits}
        if cat == "MEDICATION":
            item.update({k: attrs.get(k) for k in ["DOSAGE", "ROUTE_OR_MODE", "FREQUENCY"] if k in attrs})
            result["medications"].append(item)
        elif cat == "MEDICAL_CONDITION":
            item["icd10"] = next(
                (i["ICD10CMConcepts"][0]["Code"] for i in icd10
                 if i.get("Text", "").lower() == text.lower() and i.get("ICD10CMConcepts")), None)
            result["diagnoses"].append(item)
        elif cat in ("PROCEDURE", "TEST_TREATMENT_PROCEDURE"):
            result["procedures"].append(item)
        elif cat == "ANATOMY":
            result["anatomy"].append(item)
        else:
            result["other"].append(item)
    return result


def _extract_forms(response):
    blocks = {b["Id"]: b for b in response.get("Blocks", [])}
    pairs = {}
    for block in blocks.values():
        if block["BlockType"] != "KEY_VALUE_SET" or "KEY" not in block.get("EntityTypes", []):
            continue
        key_text = _get_text(block, blocks)
        value_id = next((r["Ids"][0] for r in block.get("Relationships", []) if r["Type"] == "VALUE"), None)
        if value_id:
            pairs[key_text] = _get_text(blocks[value_id], blocks)
    return pairs


def _get_text(block, blocks):
    text = ""
    for rel in block.get("Relationships", []):
        if rel["Type"] == "CHILD":
            for cid in rel["Ids"]:
                child = blocks.get(cid, {})
                if child.get("BlockType") == "WORD":
                    text += child.get("Text", "") + " "
    return text.strip()


def _chunk_text(text: str, max_bytes: int = 19000):
    encoded = text.encode("utf-8")
    chunks = []
    while encoded:
        chunk = encoded[:max_bytes]
        if len(encoded) > max_bytes:
            last_space = chunk.rfind(b" ")
            if last_space > 0:
                chunk = encoded[:last_space]
        chunks.append(chunk.decode("utf-8", errors="ignore"))
        encoded = encoded[len(chunk):]
    return chunks


def _update_status(document_id, patient_id, status, extra=None):
    table = dynamodb.Table(DOCUMENTS_TABLE)
    update_expr = "SET #s = :s, updatedAt = :t"
    expr_names = {"#s": "status"}
    expr_values = {":s": status, ":t": datetime.now(timezone.utc).isoformat()}
    if extra:
        for k, v in extra.items():
            update_expr += f", #{k} = :{k}"
            expr_names[f"#{k}"] = k
            expr_values[f":{k}"] = v
    table.update_item(
        Key={"documentId": document_id, "patientId": patient_id},
        UpdateExpression=update_expr,
        ExpressionAttributeNames=expr_names,
        ExpressionAttributeValues=expr_values,
    )


def _update_status_by_key(s3_key, status, error=None):
    parts = s3_key.split("/")
    if len(parts) >= 3:
        _update_status(parts[2], parts[1], status,
                       extra={"error": error} if error else None)
