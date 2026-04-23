"""
Analyze Lambda
POST /analyze/{patientId}
Reads extracted entities from DynamoDB + S3, calls Amazon Bedrock (Claude)
to generate clinical insights, saves to insights table.
"""
import json
import os
import uuid
import boto3
from datetime import datetime, timezone
from boto3.dynamodb.conditions import Key

s3 = boto3.client("s3")
bedrock = boto3.client("bedrock-runtime", region_name=os.environ.get("REGION", "us-east-1"))
dynamodb = boto3.resource("dynamodb")

PROCESSED_BUCKET = os.environ["PROCESSED_BUCKET"]
DOCUMENTS_TABLE = os.environ["DOCUMENTS_TABLE"]
PATIENTS_TABLE = os.environ["PATIENTS_TABLE"]
INSIGHTS_TABLE = os.environ["INSIGHTS_TABLE"]

# Bedrock model — Amazon Nova Lite
MODEL_ID = "amazon.nova-lite-v1:0"


def lambda_handler(event, context):
    method = event.get("httpMethod", "POST")
    path_params = event.get("pathParameters") or {}
    patient_id = path_params.get("patientId")

    if not patient_id:
        return _resp(400, {"error": "patientId is required"})

    try:
        return generate_insights(patient_id)
    except Exception as e:
        print(f"ERROR analyze {patient_id}: {e}")
        return _resp(500, {"error": str(e)})


def generate_insights(patient_id: str):
    # ── 1. Get patient record ─────────────────────────────────────────────
    patients = dynamodb.Table(PATIENTS_TABLE)
    patient_resp = patients.get_item(Key={"patientId": patient_id})
    patient = patient_resp.get("Item")
    if not patient:
        return _resp(404, {"error": f"Patient {patient_id} not found"})

    # ── 2. Get all extracted documents for this patient ───────────────────
    documents = dynamodb.Table(DOCUMENTS_TABLE)
    docs_resp = documents.query(
        IndexName="ByPatient",
        KeyConditionExpression=Key("patientId").eq(patient_id),
        FilterExpression=boto3.dynamodb.conditions.Attr("status").eq("EXTRACTED"),
    )
    docs = docs_resp.get("Items", [])

    if not docs:
        return _resp(422, {"error": "No extracted documents found. Upload and process documents first."})

    # ── 3. Load extraction payloads from S3 ───────────────────────────────
    all_entities = {
        "medications": [],
        "diagnoses": [],
        "procedures": [],
        "labValues": [],
    }
    raw_texts = []

    for doc in docs[:10]:  # cap at 10 docs to stay within context
        processed_key = doc.get("processedKey")
        if not processed_key:
            continue
        try:
            obj = s3.get_object(Bucket=PROCESSED_BUCKET, Key=processed_key)
            payload = json.loads(obj["Body"].read())
            entities = payload.get("entities", {})

            for category in all_entities:
                all_entities[category].extend(entities.get(category, []))

            if payload.get("rawText"):
                raw_texts.append(f"[{doc.get('documentType','DOC')} - {doc.get('fileName','')}]\n{payload['rawText'][:2000]}")
        except Exception as e:
            print(f"Failed to load {processed_key}: {e}")

    # ── 4. Build Bedrock prompt ───────────────────────────────────────────
    patient_age = patient.get("age", "unknown")
    patient_gender = patient.get("gender", "unknown")

    entity_summary = json.dumps({
        cat: [e["text"] for e in items[:20]]
        for cat, items in all_entities.items()
    }, indent=2)

    doc_context = "\n\n".join(raw_texts[:5])

    prompt = f"""You are a clinical decision support AI. Analyze the following patient data and provide structured medical insights.

PATIENT DEMOGRAPHICS:
- Age: {patient_age}
- Gender: {patient_gender}

EXTRACTED MEDICAL ENTITIES:
{entity_summary}

DOCUMENT EXCERPTS:
{doc_context[:4000]}

Please provide a structured clinical analysis in JSON format with the following fields:
{{
  "summary": "2-3 sentence clinical summary",
  "riskFlags": [
    {{"flag": "risk description", "severity": "HIGH|MEDIUM|LOW", "rationale": "brief explanation"}}
  ],
  "medicationReview": {{
    "concerns": ["potential interaction or concern"],
    "totalMedications": number
  }},
  "recommendedActions": [
    {{"action": "specific recommendation", "priority": "URGENT|ROUTINE|PREVENTIVE"}}
  ],
  "differentialConsiderations": ["condition to consider"],
  "dataQualityNotes": "notes on completeness or ambiguity"
}}

Return ONLY valid JSON. No markdown, no preamble."""

    # -- 5. Call Bedrock (Amazon Nova Lite) --
    print(f"Calling Bedrock Nova Lite for patient {patient_id}...")
    bedrock_response = bedrock.invoke_model(
        modelId=MODEL_ID,
        contentType="application/json",
        accept="application/json",
        body=json.dumps({
            "messages": [
                {
                    "role": "user",
                    "content": [{"text": prompt}],
                }
            ],
            "inferenceConfig": {
                "max_new_tokens": 1500,
                "temperature": 0.3,
                "top_p": 0.9,
            },
        }),
    )

    response_body = json.loads(bedrock_response["body"].read())
    # Nova Lite response path: output.message.content[0].text
    raw_insight_text = response_body["output"]["message"]["content"][0]["text"]

    # Parse JSON from model response
    try:
        insight_data = json.loads(raw_insight_text)
    except json.JSONDecodeError:
        # Fallback: extract JSON block if model added any surrounding text
        import re
        match = re.search(r'\{.*\}', raw_insight_text, re.DOTALL)
        insight_data = json.loads(match.group()) if match else {"summary": raw_insight_text}

    # ── 6. Save insight to DynamoDB ───────────────────────────────────────
    insight_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()

    insights_table = dynamodb.Table(INSIGHTS_TABLE)
    insights_table.put_item(Item={
        "insightId": insight_id,
        "patientId": patient_id,
        "insight": insight_data,
        "documentsAnalyzed": len(docs),
        "modelId": MODEL_ID,
        "createdAt": now,
    })

    print(f"Insight {insight_id} saved for patient {patient_id}")

    return _resp(200, {
        "insightId": insight_id,
        "patientId": patient_id,
        "insight": insight_data,
        "documentsAnalyzed": len(docs),
        "generatedAt": now,
    })


def _resp(status, body):
    return {
        "statusCode": status,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
        },
        "body": json.dumps(body, default=str),
    }
