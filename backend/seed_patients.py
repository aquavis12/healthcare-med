#!/usr/bin/env python3
"""
Seed test patients into DynamoDB.
Usage: python seed_patients.py --region us-east-1
"""
import boto3
import uuid
import argparse
from datetime import datetime, timezone

parser = argparse.ArgumentParser()
parser.add_argument("--region", default="us-east-1")
parser.add_argument("--table", default="healthcare-patients")
args = parser.parse_args()

dynamodb = boto3.resource("dynamodb", region_name=args.region)
table = dynamodb.Table(args.table)

PATIENTS = [
    {
        "name": "Arjun Sharma",
        "age": 58,
        "gender": "Male",
        "dob": "1966-03-14",
        "mrn": "MRN-001",
        "status": "ACTIVE",
        "conditions": ["Type 2 Diabetes", "Hypertension"],
        "primaryPhysician": "Dr. Priya Nair",
        "ward": "Cardiology",
    },
    {
        "name": "Lakshmi Reddy",
        "age": 72,
        "gender": "Female",
        "dob": "1952-08-22",
        "mrn": "MRN-002",
        "status": "ACTIVE",
        "conditions": ["Chronic Kidney Disease", "Anemia"],
        "primaryPhysician": "Dr. Venkat Rao",
        "ward": "Nephrology",
    },
    {
        "name": "Rahul Mehta",
        "age": 35,
        "gender": "Male",
        "dob": "1989-11-05",
        "mrn": "MRN-003",
        "status": "ACTIVE",
        "conditions": ["Asthma"],
        "primaryPhysician": "Dr. Sunita Joshi",
        "ward": "Pulmonology",
    },
]

now = datetime.now(timezone.utc).isoformat()
created = []

for p in PATIENTS:
    patient_id = str(uuid.uuid4())
    item = {
        "patientId": patient_id,
        "createdAt": now,
        "updatedAt": now,
        **p,
    }
    table.put_item(Item=item)
    created.append({"patientId": patient_id, "name": p["name"]})
    print(f"Created: {p['name']} → {patient_id}")

print(f"\nSeeded {len(created)} patients into {args.table}")
print("\nPatient IDs for testing:")
for c in created:
    print(f"  {c['name']}: {c['patientId']}")
