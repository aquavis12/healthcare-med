#!/usr/bin/env python3
import boto3
from boto3.dynamodb.conditions import Key

dynamodb = boto3.resource('dynamodb', region_name='us-east-1')
table = dynamodb.Table('healthcare-dev-documents')

response = table.query(
    IndexName='ByPatient',
    KeyConditionExpression=Key('patientId').eq('pt-001')
)

docs = response.get('Items', [])
print(f"Found {len(docs)} documents for pt-001:\n")

for doc in docs:
    print(f"ID: {doc['documentId']}")
    print(f"File: {doc.get('fileName', 'N/A')}")
    print(f"Status: {doc.get('status', 'N/A')}")
    print(f"S3 Key: {doc.get('s3Key', 'N/A')}")
    print(f"Uploaded: {doc.get('uploadedAt', 'N/A')}")
    print("-" * 60)
