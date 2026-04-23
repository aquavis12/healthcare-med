# ── Patients table ────────────────────────────────────────────────────────────
resource "aws_dynamodb_table" "patients" {
  name         = "${local.prefix}-patients"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "patientId"

  attribute {
    name = "patientId"
    type = "S"
  }
  attribute {
    name = "status"
    type = "S"
  }
  attribute {
    name = "createdAt"
    type = "S"
  }

  global_secondary_index {
    name            = "ByStatus"
    hash_key        = "status"
    range_key       = "createdAt"
    projection_type = "ALL"
  }

  server_side_encryption {
    enabled = true
  }

  point_in_time_recovery {
    enabled = true
  }

  lifecycle {
    prevent_destroy = false  # set to true in prod
  }
}

# ── Documents table ───────────────────────────────────────────────────────────
resource "aws_dynamodb_table" "documents" {
  name         = "${local.prefix}-documents"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "documentId"
  range_key    = "patientId"

  attribute {
    name = "documentId"
    type = "S"
  }
  attribute {
    name = "patientId"
    type = "S"
  }
  attribute {
    name = "uploadedAt"
    type = "S"
  }

  global_secondary_index {
    name            = "ByPatient"
    hash_key        = "patientId"
    range_key       = "uploadedAt"
    projection_type = "ALL"
  }

  server_side_encryption {
    enabled = true
  }

  point_in_time_recovery {
    enabled = true
  }
}

# ── Insights table ────────────────────────────────────────────────────────────
resource "aws_dynamodb_table" "insights" {
  name         = "${local.prefix}-insights"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "insightId"
  range_key    = "patientId"

  attribute {
    name = "insightId"
    type = "S"
  }
  attribute {
    name = "patientId"
    type = "S"
  }
  attribute {
    name = "createdAt"
    type = "S"
  }

  global_secondary_index {
    name            = "ByPatient"
    hash_key        = "patientId"
    range_key       = "createdAt"
    projection_type = "ALL"
  }

  server_side_encryption {
    enabled = true
  }

  point_in_time_recovery {
    enabled = true
  }
}
