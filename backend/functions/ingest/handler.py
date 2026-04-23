"""
Ingest Lambda
POST /documents        → presigned S3 upload URL (requires existing patient)
POST /patients         → create new patient
POST /quick-analyze    → upload doc without patient record (creates temp patient)
"""
import json, os, uuid, boto3
from datetime import datetime, timezone

s3 = boto3.client("s3")
dynamodb = boto3.resource("dynamodb")

RAW_BUCKET       = os.environ["RAW_BUCKET"]
PATIENTS_TABLE   = os.environ["PATIENTS_TABLE"]
DOCUMENTS_TABLE  = os.environ["DOCUMENTS_TABLE"]


def lambda_handler(event, context):
    method = event.get("httpMethod", "POST")
    path   = event.get("path", "")

    if method == "POST" and "/patients" in path and "/documents" not in path and "/analyze" not in path:
        return handle_create_patient(event)
    if method == "POST" and "/quick-analyze" in path:
        return handle_quick_analyze(event)
    if method == "POST" and "/documents" in path:
        return handle_upload_request(event)
    return _resp(404, {"error": "Not found"})


# ── Create patient ─────────────────────────────────────────────────────────────
def handle_create_patient(event):
    try:
        body = json.loads(event.get("body") or "{}")
        name = body.get("name", "").strip()
        if not name:
            return _resp(400, {"error": "name is required"})

        patient_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()

        patients = dynamodb.Table(PATIENTS_TABLE)
        item = {
            "patientId":        patient_id,
            "name":             name,
            "age":              body.get("age"),
            "gender":           body.get("gender", ""),
            "dob":              body.get("dob", ""),
            "mrn":              body.get("mrn") or f"MRN-{patient_id[:8].upper()}",
            "status":           "ACTIVE",
            "ward":             body.get("ward", ""),
            "primaryPhysician": body.get("primaryPhysician", ""),
            "conditions":       body.get("conditions", []),
            "createdAt":        now,
            "updatedAt":        now,
        }
        # remove None values so DynamoDB doesn't complain
        item = {k: v for k, v in item.items() if v is not None}
        patients.put_item(Item=item)
        return _resp(201, {"patientId": patient_id, "patient": item})

    except Exception as e:
        print(f"ERROR create_patient: {e}")
        return _resp(500, {"error": str(e)})


# ── Quick analyze (no existing patient needed) ────────────────────────────────
def handle_quick_analyze(event):
    try:
        body = json.loads(event.get("body") or "{}")
        file_name    = body.get("fileName", "document.txt")
        content_type = body.get("contentType", "text/plain")
        label        = body.get("label", "Quick Analysis")   # display name / description

        # Create a temporary patient record
        patient_id  = "quick-" + str(uuid.uuid4())
        document_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()

        patients = dynamodb.Table(PATIENTS_TABLE)
        patients.put_item(Item={
            "patientId":  patient_id,
            "name":       label,
            "age":        None,
            "gender":     "",
            "mrn":        f"QUICK-{patient_id[6:14].upper()}",
            "status":     "ACTIVE",
            "ward":       "Quick Analysis",
            "conditions": [],
            "isQuick":    True,   # flag so dashboard can show differently
            "createdAt":  now,
            "updatedAt":  now,
        })

        s3_key = f"documents/{patient_id}/{document_id}/{file_name}"
        documents = dynamodb.Table(DOCUMENTS_TABLE)
        documents.put_item(Item={
            "documentId":   document_id,
            "patientId":    patient_id,
            "fileName":     file_name,
            "documentType": "GENERAL",
            "s3Key":        s3_key,
            "status":       "PENDING",
            "uploadedAt":   now,
            "updatedAt":    now,
        })

        presigned_url = s3.generate_presigned_url(
            "put_object",
            Params={"Bucket": RAW_BUCKET, "Key": s3_key, "ContentType": content_type},
            ExpiresIn=600,
        )
        return _resp(200, {
            "patientId":  patient_id,
            "documentId": document_id,
            "uploadUrl":  presigned_url,
            "s3Key":      s3_key,
            "isQuick":    True,
        })

    except Exception as e:
        print(f"ERROR quick_analyze: {e}")
        return _resp(500, {"error": str(e)})


# ── Upload document for existing patient ──────────────────────────────────────
def handle_upload_request(event):
    try:
        body = json.loads(event.get("body") or "{}")
        patient_id   = body.get("patientId")
        file_name    = body.get("fileName")
        content_type = body.get("contentType", "application/octet-stream")
        doc_type     = body.get("documentType", "GENERAL")

        if not patient_id or not file_name:
            return _resp(400, {"error": "patientId and fileName are required"})

        patients = dynamodb.Table(PATIENTS_TABLE)
        patient  = patients.get_item(Key={"patientId": patient_id}).get("Item")
        if not patient:
            return _resp(404, {"error": f"Patient {patient_id} not found"})

        document_id = str(uuid.uuid4())
        s3_key      = f"documents/{patient_id}/{document_id}/{file_name}"
        now         = datetime.now(timezone.utc).isoformat()

        documents = dynamodb.Table(DOCUMENTS_TABLE)
        documents.put_item(Item={
            "documentId":   document_id,
            "patientId":    patient_id,
            "fileName":     file_name,
            "documentType": doc_type,
            "s3Key":        s3_key,
            "status":       "PENDING",
            "uploadedAt":   now,
            "updatedAt":    now,
        })

        presigned_url = s3.generate_presigned_url(
            "put_object",
            Params={"Bucket": RAW_BUCKET, "Key": s3_key, "ContentType": content_type},
            ExpiresIn=600,
        )
        return _resp(200, {
            "documentId": document_id,
            "uploadUrl":  presigned_url,
            "s3Key":      s3_key,
        })

    except Exception as e:
        print(f"ERROR upload: {e}")
        return _resp(500, {"error": "Internal server error"})


def _resp(status, body):
    return {
        "statusCode": status,
        "headers": {"Content-Type": "application/json", "Access-Control-Allow-Origin": "*"},
        "body": json.dumps(body, default=str),
    }
