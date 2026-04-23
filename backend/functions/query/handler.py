"""
Query Lambda — read-only dashboard API
GET /patients              → list all patients
GET /patients/{id}         → patient detail + documents + latest insight
GET /insights/{patientId}  → all insights for patient
GET /documents/{patientId} → documents for patient
GET /view/{patientId}/{documentId} → presigned S3 GET URL
"""
import json, os, boto3
from boto3.dynamodb.conditions import Key, Attr

dynamodb = boto3.resource("dynamodb")

PATIENTS_TABLE  = os.environ["PATIENTS_TABLE"]
DOCUMENTS_TABLE = os.environ["DOCUMENTS_TABLE"]
INSIGHTS_TABLE  = os.environ["INSIGHTS_TABLE"]
RAW_BUCKET      = os.environ["RAW_BUCKET"]


def lambda_handler(event, context):
    path        = event.get("path", "")
    path_params = event.get("pathParameters") or {}
    query_params = event.get("queryStringParameters") or {}

    try:
        # /view/{patientId}/{documentId}
        if "/view/" in path:
            patient_id  = path_params.get("patientId", "")
            document_id = path_params.get("documentId", "")
            return get_document_view_url(document_id, patient_id)

        # /patients/{patientId}
        if "/patients/" in path and path_params.get("patientId"):
            return get_patient_detail(path_params["patientId"])

        # /patients
        if "/patients" in path:
            return list_patients(query_params)

        # /insights/{patientId}
        if "/insights/" in path and path_params.get("patientId"):
            return get_patient_insights(path_params["patientId"])

        # DELETE /documents/{patientId}/{documentId}
        if event.get("httpMethod") == "DELETE" and "/documents/" in path and path_params.get("documentId"):
            return soft_delete_document(path_params["documentId"], path_params.get("patientId",""))

        # /documents/{patientId}
        if "/documents/" in path and path_params.get("patientId"):
            return get_patient_documents(path_params["patientId"])

        return _resp(404, {"error": "Route not found", "path": path})

    except Exception as e:
        print(f"ERROR query: {e}")
        return _resp(500, {"error": "Internal server error"})


# ── Handlers ──────────────────────────────────────────────────────────────────

def list_patients(params):
    table  = dynamodb.Table(PATIENTS_TABLE)
    status = params.get("status")
    limit  = min(int(params.get("limit", 100)), 200)

    if status:
        resp = table.query(
            IndexName="ByStatus",
            KeyConditionExpression=Key("status").eq(status),
            Limit=limit,
            ScanIndexForward=False,
        )
    else:
        resp = table.scan(Limit=limit)

    patients = resp.get("Items", [])
    for p in patients:
        p["documentCount"] = _get_doc_count(p["patientId"])

    return _resp(200, {"patients": patients, "count": len(patients)})


def get_patient_detail(patient_id):
    patient = dynamodb.Table(PATIENTS_TABLE).get_item(
        Key={"patientId": patient_id}
    ).get("Item")
    if not patient:
        return _resp(404, {"error": f"Patient {patient_id} not found"})

    docs_resp = dynamodb.Table(DOCUMENTS_TABLE).query(
        IndexName="ByPatient",
        KeyConditionExpression=Key("patientId").eq(patient_id),
        ScanIndexForward=False,
        Limit=50,
    )
    insights_resp = dynamodb.Table(INSIGHTS_TABLE).query(
        IndexName="ByPatient",
        KeyConditionExpression=Key("patientId").eq(patient_id),
        ScanIndexForward=False,
        Limit=1,
    )
    docs = [d for d in docs_resp.get("Items", []) if d.get("status") != "DELETED"]
    return _resp(200, {
        "patient":       patient,
        "documents":     docs,
        "latestInsight": insights_resp["Items"][0] if insights_resp.get("Items") else None,
    })


def get_patient_insights(patient_id):
    resp = dynamodb.Table(INSIGHTS_TABLE).query(
        IndexName="ByPatient",
        KeyConditionExpression=Key("patientId").eq(patient_id),
        ScanIndexForward=False,
        Limit=10,
    )
    return _resp(200, {"insights": resp.get("Items", []), "patientId": patient_id})


def get_patient_documents(patient_id):
    resp = dynamodb.Table(DOCUMENTS_TABLE).query(
        IndexName="ByPatient",
        KeyConditionExpression=Key("patientId").eq(patient_id),
        ScanIndexForward=False,
    )
    # Filter out soft-deleted docs from the UI
    docs = [d for d in resp.get("Items", []) if d.get("status") != "DELETED"]
    return _resp(200, {"documents": docs, "patientId": patient_id})


def get_document_view_url(document_id, patient_id):
    """Return a presigned GET URL (5 min) for the original uploaded document."""
    if not document_id or not patient_id:
        return _resp(400, {"error": "patientId and documentId are required"})

    doc = dynamodb.Table(DOCUMENTS_TABLE).get_item(
        Key={"documentId": document_id, "patientId": patient_id}
    ).get("Item")

    if not doc:
        return _resp(404, {"error": "Document not found"})

    s3_key = doc.get("s3Key")
    if not s3_key:
        return _resp(404, {"error": "Document has no S3 key"})

    s3 = boto3.client("s3")
    url = s3.generate_presigned_url(
        "get_object",
        Params={"Bucket": RAW_BUCKET, "Key": s3_key},
        ExpiresIn=300,
    )
    return _resp(200, {
        "viewUrl":    url,
        "fileName":   doc.get("fileName"),
        "documentId": document_id,
    })


def soft_delete_document(document_id, patient_id):
    """Soft delete — marks status=DELETED in DynamoDB. S3 data kept for audit."""
    from datetime import datetime, timezone
    if not document_id or not patient_id:
        return _resp(400, {"error": "patientId and documentId are required"})

    table = dynamodb.Table(DOCUMENTS_TABLE)
    # verify it exists first
    doc = table.get_item(Key={"documentId": document_id, "patientId": patient_id}).get("Item")
    if not doc:
        return _resp(404, {"error": "Document not found"})
    if doc.get("status") == "DELETED":
        return _resp(409, {"error": "Document already deleted"})

    table.update_item(
        Key={"documentId": document_id, "patientId": patient_id},
        UpdateExpression="SET #s = :s, deletedAt = :t, updatedAt = :t",
        ExpressionAttributeNames={"#s": "status"},
        ExpressionAttributeValues={
            ":s": "DELETED",
            ":t": datetime.now(timezone.utc).isoformat(),
        },
    )
    return _resp(200, {"message": "Document deleted", "documentId": document_id, "note": "Data retained in S3 for audit"})


def _get_doc_count(patient_id):
    try:
        return dynamodb.Table(DOCUMENTS_TABLE).query(
            IndexName="ByPatient",
            KeyConditionExpression=Key("patientId").eq(patient_id),
            Select="COUNT",
        ).get("Count", 0)
    except Exception:
        return 0


def _resp(status, body):
    return {
        "statusCode": status,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
        },
        "body": json.dumps(body, default=str),
    }
