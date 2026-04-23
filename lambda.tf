# ── Common env vars passed to every Lambda ────────────────────────────────────
locals {
  lambda_env = {
    RAW_BUCKET       = aws_s3_bucket.raw.bucket
    PROCESSED_BUCKET = aws_s3_bucket.processed.bucket
    PATIENTS_TABLE   = aws_dynamodb_table.patients.name
    DOCUMENTS_TABLE  = aws_dynamodb_table.documents.name
    INSIGHTS_TABLE   = aws_dynamodb_table.insights.name
    REGION           = local.region
    LOG_LEVEL        = "INFO"
  }
}

# ── Package Lambda source code into zip archives ──────────────────────────────
locals {
  backend_path = "${path.module}/backend/functions"
}

data "archive_file" "ingest" {
  type        = "zip"
  source_dir  = "${local.backend_path}/ingest"
  output_path = "${path.module}/.lambda-zips/ingest.zip"
}

data "archive_file" "extract" {
  type        = "zip"
  source_dir  = "${local.backend_path}/extract"
  output_path = "${path.module}/.lambda-zips/extract.zip"
}

data "archive_file" "analyze" {
  type        = "zip"
  source_dir  = "${local.backend_path}/analyze"
  output_path = "${path.module}/.lambda-zips/analyze.zip"
}

data "archive_file" "query" {
  type        = "zip"
  source_dir  = "${local.backend_path}/query"
  output_path = "${path.module}/.lambda-zips/query.zip"
}

# ── Ingest Lambda ─────────────────────────────────────────────────────────────
resource "aws_lambda_function" "ingest" {
  function_name    = "${local.prefix}-ingest"
  role             = aws_iam_role.ingest.arn
  runtime          = "python3.12"
  handler          = "handler.lambda_handler"
  filename         = data.archive_file.ingest.output_path
  source_code_hash = data.archive_file.ingest.output_base64sha256
  timeout          = 30
  memory_size      = 256

  environment {
    variables = local.lambda_env
  }
}

resource "aws_cloudwatch_log_group" "ingest" {
  name              = "/aws/lambda/${aws_lambda_function.ingest.function_name}"
  retention_in_days = 30
}

# ── Extract Lambda ────────────────────────────────────────────────────────────
resource "aws_lambda_function" "extract" {
  function_name    = "${local.prefix}-extract"
  role             = aws_iam_role.extract.arn
  runtime          = "python3.12"
  handler          = "handler.lambda_handler"
  filename         = data.archive_file.extract.output_path
  source_code_hash = data.archive_file.extract.output_base64sha256
  timeout          = 300
  memory_size      = 512

  environment {
    variables = local.lambda_env
  }
}

resource "aws_cloudwatch_log_group" "extract" {
  name              = "/aws/lambda/${aws_lambda_function.extract.function_name}"
  retention_in_days = 30
}

# Allow S3 to invoke the extract Lambda
resource "aws_lambda_permission" "allow_s3_extract" {
  statement_id  = "AllowS3Invoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.extract.function_name
  principal     = "s3.amazonaws.com"
  source_arn    = aws_s3_bucket.raw.arn
}

# ── Analyze Lambda ────────────────────────────────────────────────────────────
resource "aws_lambda_function" "analyze" {
  function_name    = "${local.prefix}-analyze"
  role             = aws_iam_role.analyze.arn
  runtime          = "python3.12"
  handler          = "handler.lambda_handler"
  filename         = data.archive_file.analyze.output_path
  source_code_hash = data.archive_file.analyze.output_base64sha256
  timeout          = 120
  memory_size      = 512

  environment {
    variables = local.lambda_env
  }
}

resource "aws_cloudwatch_log_group" "analyze" {
  name              = "/aws/lambda/${aws_lambda_function.analyze.function_name}"
  retention_in_days = 30
}

# ── Query Lambda ──────────────────────────────────────────────────────────────
resource "aws_lambda_function" "query" {
  function_name    = "${local.prefix}-query"
  role             = aws_iam_role.query.arn
  runtime          = "python3.12"
  handler          = "handler.lambda_handler"
  filename         = data.archive_file.query.output_path
  source_code_hash = data.archive_file.query.output_base64sha256
  timeout          = 30
  memory_size      = 256

  environment {
    variables = local.lambda_env
  }
}

resource "aws_cloudwatch_log_group" "query" {
  name              = "/aws/lambda/${aws_lambda_function.query.function_name}"
  retention_in_days = 30
}
