#!/usr/bin/env python3
"""
Cleanup script to remove PENDING documents from DynamoDB
"""
import boto3
import sys
from boto3.dynamodb.conditions import Key, Attr

def cleanup_pending_documents(patient_id, region='us-east-1'):
    dynamodb = boto3.resource('dynamodb', region_name=region)
    table = dynamodb.Table('healthcare-dev-documents')
    
    # Query all documents for this patient
    response = table.query(
        IndexName='ByPatient',
        KeyConditionExpression=Key('patientId').eq(patient_id),
        FilterExpression=Attr('status').eq('PENDING')
    )
    
    pending_docs = response.get('Items', [])
    
    if not pending_docs:
        print(f"No PENDING documents found for patient {patient_id}")
        return
    
    print(f"Found {len(pending_docs)} PENDING documents for patient {patient_id}")
    
    for doc in pending_docs:
        doc_id = doc['documentId']
        file_name = doc.get('fileName', 'unknown')
        print(f"  Deleting: {file_name} (ID: {doc_id})")
        
        try:
            table.delete_item(
                Key={
                    'documentId': doc_id,
                    'patientId': patient_id
                }
            )
            print(f"    ✓ Deleted")
        except Exception as e:
            print(f"    ✗ Error: {e}")
    
    print(f"\nCleanup complete! Removed {len(pending_docs)} documents.")

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Usage: python cleanup-pending-docs.py <patient_id>")
        print("Example: python cleanup-pending-docs.py pt-001")
        sys.exit(1)
    
    patient_id = sys.argv[1]
    cleanup_pending_documents(patient_id)
