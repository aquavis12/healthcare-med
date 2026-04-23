#!/usr/bin/env python3
import boto3
import json
from boto3.dynamodb.conditions import Key
from decimal import Decimal

class DecimalEncoder(json.JSONEncoder):
    def default(self, o):
        if isinstance(o, Decimal):
            return float(o)
        return super().default(o)

dynamodb = boto3.resource('dynamodb', region_name='us-east-1')
table = dynamodb.Table('healthcare-dev-insights')

response = table.query(
    IndexName='ByPatient',
    KeyConditionExpression=Key('patientId').eq('pt-001'),
    ScanIndexForward=False,
    Limit=1
)

insights = response.get('Items', [])

if not insights:
    print("No insights found for pt-001")
else:
    insight = insights[0]
    print("Latest Insight:")
    print(f"ID: {insight['insightId']}")
    print(f"Created: {insight['createdAt']}")
    print(f"Documents Analyzed: {insight['documentsAnalyzed']}")
    print("\nInsight Data:")
    print(json.dumps(insight['insight'], indent=2, cls=DecimalEncoder))
    
    # Check for diet recommendations
    if 'dietaryRecommendations' in insight['insight']:
        print(f"\n✓ Diet recommendations found: {len(insight['insight']['dietaryRecommendations'])}")
    else:
        print("\n✗ No diet recommendations in insight")
        print(f"Available keys: {list(insight['insight'].keys())}")
