# ── REST API ──────────────────────────────────────────────────────────────────
resource "aws_api_gateway_rest_api" "main" {
  name        = "${local.prefix}-api"
  description = "Healthcare Analytics Platform API"

  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

# ── Cognito authorizer ────────────────────────────────────────────────────────
resource "aws_api_gateway_authorizer" "cognito" {
  name                   = "cognito-authorizer"
  rest_api_id            = aws_api_gateway_rest_api.main.id
  type                   = "COGNITO_USER_POOLS"
  provider_arns          = [aws_cognito_user_pool.main.arn]
  identity_source        = "method.request.header.Authorization"
}

# ── Helper locals ──────────────────────────────────────────────────────────────
locals {
  authorizer_id = aws_api_gateway_authorizer.cognito.id
  api_id        = aws_api_gateway_rest_api.main.id
  root_id       = aws_api_gateway_rest_api.main.root_resource_id
}

# ── /patients ─────────────────────────────────────────────────────────────────
resource "aws_api_gateway_resource" "patients" {
  rest_api_id = local.api_id
  parent_id   = local.root_id
  path_part   = "patients"
}

resource "aws_api_gateway_method" "patients_get" {
  rest_api_id   = local.api_id
  resource_id   = aws_api_gateway_resource.patients.id
  http_method   = "GET"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = local.authorizer_id
}

resource "aws_api_gateway_integration" "patients_get" {
  rest_api_id             = local.api_id
  resource_id             = aws_api_gateway_resource.patients.id
  http_method             = aws_api_gateway_method.patients_get.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.query.invoke_arn
}

resource "aws_lambda_permission" "apigw_query_patients" {
  statement_id  = "AllowAPIGWPatients"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.query.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*/*"
}

# ── /patients/{patientId} ─────────────────────────────────────────────────────
resource "aws_api_gateway_resource" "patient" {
  rest_api_id = local.api_id
  parent_id   = aws_api_gateway_resource.patients.id
  path_part   = "{patientId}"
}

resource "aws_api_gateway_method" "patient_get" {
  rest_api_id   = local.api_id
  resource_id   = aws_api_gateway_resource.patient.id
  http_method   = "GET"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = local.authorizer_id
  request_parameters = {
    "method.request.path.patientId" = true
  }
}

resource "aws_api_gateway_integration" "patient_get" {
  rest_api_id             = local.api_id
  resource_id             = aws_api_gateway_resource.patient.id
  http_method             = aws_api_gateway_method.patient_get.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.query.invoke_arn
}

# ── /documents ────────────────────────────────────────────────────────────────
resource "aws_api_gateway_resource" "documents" {
  rest_api_id = local.api_id
  parent_id   = local.root_id
  path_part   = "documents"
}

resource "aws_api_gateway_method" "documents_post" {
  rest_api_id   = local.api_id
  resource_id   = aws_api_gateway_resource.documents.id
  http_method   = "POST"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = local.authorizer_id
}

resource "aws_api_gateway_integration" "documents_post" {
  rest_api_id             = local.api_id
  resource_id             = aws_api_gateway_resource.documents.id
  http_method             = aws_api_gateway_method.documents_post.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.ingest.invoke_arn
}

resource "aws_lambda_permission" "apigw_ingest" {
  statement_id  = "AllowAPIGWIngest"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.ingest.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*/*"
}

# ── /analyze/{patientId} ──────────────────────────────────────────────────────
resource "aws_api_gateway_resource" "analyze" {
  rest_api_id = local.api_id
  parent_id   = local.root_id
  path_part   = "analyze"
}

resource "aws_api_gateway_resource" "analyze_patient" {
  rest_api_id = local.api_id
  parent_id   = aws_api_gateway_resource.analyze.id
  path_part   = "{patientId}"
}

resource "aws_api_gateway_method" "analyze_post" {
  rest_api_id   = local.api_id
  resource_id   = aws_api_gateway_resource.analyze_patient.id
  http_method   = "POST"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = local.authorizer_id
}

resource "aws_api_gateway_integration" "analyze_post" {
  rest_api_id             = local.api_id
  resource_id             = aws_api_gateway_resource.analyze_patient.id
  http_method             = aws_api_gateway_method.analyze_post.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.analyze.invoke_arn
}

resource "aws_lambda_permission" "apigw_analyze" {
  statement_id  = "AllowAPIGWAnalyze"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.analyze.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*/*"
}

# ── /insights/{patientId} ─────────────────────────────────────────────────────
resource "aws_api_gateway_resource" "insights" {
  rest_api_id = local.api_id
  parent_id   = local.root_id
  path_part   = "insights"
}

resource "aws_api_gateway_resource" "insights_patient" {
  rest_api_id = local.api_id
  parent_id   = aws_api_gateway_resource.insights.id
  path_part   = "{patientId}"
}

resource "aws_api_gateway_method" "insights_get" {
  rest_api_id   = local.api_id
  resource_id   = aws_api_gateway_resource.insights_patient.id
  http_method   = "GET"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = local.authorizer_id
}

resource "aws_api_gateway_integration" "insights_get" {
  rest_api_id             = local.api_id
  resource_id             = aws_api_gateway_resource.insights_patient.id
  http_method             = aws_api_gateway_method.insights_get.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.query.invoke_arn
}

# ── CORS OPTIONS methods ──────────────────────────────────────────────────────
locals {
  cors_resources = {
    patients         = aws_api_gateway_resource.patients.id
    patient          = aws_api_gateway_resource.patient.id
    documents        = aws_api_gateway_resource.documents.id
    analyze_patient  = aws_api_gateway_resource.analyze_patient.id
    insights_patient = aws_api_gateway_resource.insights_patient.id
  }
}

resource "aws_api_gateway_method" "cors" {
  for_each      = local.cors_resources
  rest_api_id   = local.api_id
  resource_id   = each.value
  http_method   = "OPTIONS"
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "cors" {
  for_each    = local.cors_resources
  rest_api_id = local.api_id
  resource_id = each.value
  http_method = aws_api_gateway_method.cors[each.key].http_method
  type        = "MOCK"
  request_templates = {
    "application/json" = "{\"statusCode\": 200}"
  }
}

resource "aws_api_gateway_method_response" "cors" {
  for_each    = local.cors_resources
  rest_api_id = local.api_id
  resource_id = each.value
  http_method = aws_api_gateway_method.cors[each.key].http_method
  status_code = "200"
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = true
    "method.response.header.Access-Control-Allow-Methods" = true
    "method.response.header.Access-Control-Allow-Origin"  = true
  }
}

resource "aws_api_gateway_integration_response" "cors" {
  for_each    = local.cors_resources
  rest_api_id = local.api_id
  resource_id = each.value
  http_method = aws_api_gateway_method.cors[each.key].http_method
  status_code = "200"
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = "'Content-Type,Authorization'"
    "method.response.header.Access-Control-Allow-Methods" = "'GET,POST,OPTIONS'"
    "method.response.header.Access-Control-Allow-Origin"  = "'*'"
  }
  depends_on = [aws_api_gateway_integration.cors]
}

# ── Deployment ────────────────────────────────────────────────────────────────
resource "aws_api_gateway_deployment" "main" {
  rest_api_id = local.api_id

  triggers = {
    redeployment = sha1(jsonencode([
      aws_api_gateway_integration.patients_get,
      aws_api_gateway_integration.patients_post,
      aws_api_gateway_integration.patient_get,
      aws_api_gateway_integration.documents_post,
      aws_api_gateway_integration.analyze_post,
      aws_api_gateway_integration.insights_get,
      aws_api_gateway_integration.quick_analyze_post,
      aws_api_gateway_integration.view_get,
    ]))
  }

  lifecycle {
    create_before_destroy = true
  }

  depends_on = [
    aws_api_gateway_integration.patients_get,
    aws_api_gateway_integration.patients_post,
    aws_api_gateway_integration.patient_get,
    aws_api_gateway_integration.documents_post,
    aws_api_gateway_integration.analyze_post,
    aws_api_gateway_integration.insights_get,
    aws_api_gateway_integration.quick_analyze_post,
    aws_api_gateway_integration.view_get,
  ]
}

resource "aws_api_gateway_stage" "prod" {
  rest_api_id   = local.api_id
  deployment_id = aws_api_gateway_deployment.main.id
  stage_name    = "prod"
}


# ── /view/{patientId}/{documentId} (presigned download URL) ───────────────────
resource "aws_api_gateway_resource" "view_root" {
  rest_api_id = local.api_id
  parent_id   = local.root_id
  path_part   = "view"
}

resource "aws_api_gateway_resource" "view_patient" {
  rest_api_id = local.api_id
  parent_id   = aws_api_gateway_resource.view_root.id
  path_part   = "{patientId}"
}

resource "aws_api_gateway_resource" "view_document" {
  rest_api_id = local.api_id
  parent_id   = aws_api_gateway_resource.view_patient.id
  path_part   = "{documentId}"
}

resource "aws_api_gateway_method" "view_get" {
  rest_api_id   = local.api_id
  resource_id   = aws_api_gateway_resource.view_document.id
  http_method   = "GET"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = local.authorizer_id
  request_parameters = {
    "method.request.path.patientId"  = true
    "method.request.path.documentId" = true
  }
}

resource "aws_api_gateway_integration" "view_get" {
  rest_api_id             = local.api_id
  resource_id             = aws_api_gateway_resource.view_document.id
  http_method             = aws_api_gateway_method.view_get.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.query.invoke_arn
}

resource "aws_api_gateway_method_response" "view_get" {
  rest_api_id = local.api_id
  resource_id = aws_api_gateway_resource.view_document.id
  http_method = aws_api_gateway_method.view_get.http_method
  status_code = "200"
  response_parameters = {
    "method.response.header.Access-Control-Allow-Origin" = true
  }
}

resource "aws_api_gateway_integration_response" "view_get" {
  rest_api_id = local.api_id
  resource_id = aws_api_gateway_resource.view_document.id
  http_method = aws_api_gateway_method.view_get.http_method
  status_code = "200"
  response_parameters = {
    "method.response.header.Access-Control-Allow-Origin" = "'*'"
  }
  depends_on = [aws_api_gateway_integration.view_get]
}

resource "aws_api_gateway_method" "view_options" {
  rest_api_id   = local.api_id
  resource_id   = aws_api_gateway_resource.view_document.id
  http_method   = "OPTIONS"
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "view_options" {
  rest_api_id = local.api_id
  resource_id = aws_api_gateway_resource.view_document.id
  http_method = aws_api_gateway_method.view_options.http_method
  type        = "MOCK"
  request_templates = { "application/json" = jsonencode({ statusCode = 200 }) }
}

resource "aws_api_gateway_method_response" "view_options" {
  rest_api_id = local.api_id
  resource_id = aws_api_gateway_resource.view_document.id
  http_method = aws_api_gateway_method.view_options.http_method
  status_code = "200"
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = true
    "method.response.header.Access-Control-Allow-Methods" = true
    "method.response.header.Access-Control-Allow-Origin"  = true
  }
}

resource "aws_api_gateway_integration_response" "view_options" {
  rest_api_id = local.api_id
  resource_id = aws_api_gateway_resource.view_document.id
  http_method = aws_api_gateway_method.view_options.http_method
  status_code = "200"
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = "'Content-Type,Authorization'"
    "method.response.header.Access-Control-Allow-Methods" = "'GET,OPTIONS'"
    "method.response.header.Access-Control-Allow-Origin"  = "'*'"
  }
  depends_on = [aws_api_gateway_integration.view_options]
}

# ── /quick-analysis ───────────────────────────────────────────────────────────
resource "aws_api_gateway_resource" "quick_analysis" {
  rest_api_id = local.api_id
  parent_id   = local.root_id
  path_part   = "quick-analysis"
}

resource "aws_api_gateway_method" "quick_analysis_post" {
  rest_api_id   = local.api_id
  resource_id   = aws_api_gateway_resource.quick_analysis.id
  http_method   = "POST"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = local.authorizer_id
}

resource "aws_api_gateway_integration" "quick_analysis_post" {
  rest_api_id             = local.api_id
  resource_id             = aws_api_gateway_resource.quick_analysis.id
  http_method             = aws_api_gateway_method.quick_analysis_post.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.ingest.invoke_arn
}

resource "aws_api_gateway_method" "quick_analysis_options" {
  rest_api_id   = local.api_id
  resource_id   = aws_api_gateway_resource.quick_analysis.id
  http_method   = "OPTIONS"
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "quick_analysis_options" {
  rest_api_id = local.api_id
  resource_id = aws_api_gateway_resource.quick_analysis.id
  http_method = aws_api_gateway_method.quick_analysis_options.http_method
  type        = "MOCK"
  request_templates = { "application/json" = "{\"statusCode\": 200}" }
}

resource "aws_api_gateway_method_response" "quick_analysis_options" {
  rest_api_id = local.api_id
  resource_id = aws_api_gateway_resource.quick_analysis.id
  http_method = aws_api_gateway_method.quick_analysis_options.http_method
  status_code = "200"
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = true
    "method.response.header.Access-Control-Allow-Methods" = true
    "method.response.header.Access-Control-Allow-Origin"  = true
  }
}

resource "aws_api_gateway_integration_response" "quick_analysis_options" {
  rest_api_id = local.api_id
  resource_id = aws_api_gateway_resource.quick_analysis.id
  http_method = aws_api_gateway_method.quick_analysis_options.http_method
  status_code = "200"
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = "'Content-Type,Authorization'"
    "method.response.header.Access-Control-Allow-Methods" = "'GET,POST,OPTIONS'"
    "method.response.header.Access-Control-Allow-Origin"  = "'*'"
  }
  depends_on = [aws_api_gateway_integration.quick_analysis_options]
}

# ── POST /patients (create new patient) ───────────────────────────────────────
resource "aws_api_gateway_method" "patients_post" {
  rest_api_id   = local.api_id
  resource_id   = aws_api_gateway_resource.patients.id
  http_method   = "POST"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = local.authorizer_id
}

resource "aws_api_gateway_integration" "patients_post" {
  rest_api_id             = local.api_id
  resource_id             = aws_api_gateway_resource.patients.id
  http_method             = aws_api_gateway_method.patients_post.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.ingest.invoke_arn
}

# ── /quick-analyze ────────────────────────────────────────────────────────────
resource "aws_api_gateway_resource" "quick_analyze" {
  rest_api_id = local.api_id
  parent_id   = local.root_id
  path_part   = "quick-analyze"
}

resource "aws_api_gateway_method" "quick_analyze_post" {
  rest_api_id   = local.api_id
  resource_id   = aws_api_gateway_resource.quick_analyze.id
  http_method   = "POST"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = local.authorizer_id
}

resource "aws_api_gateway_integration" "quick_analyze_post" {
  rest_api_id             = local.api_id
  resource_id             = aws_api_gateway_resource.quick_analyze.id
  http_method             = aws_api_gateway_method.quick_analyze_post.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.ingest.invoke_arn
}

resource "aws_api_gateway_method" "quick_analyze_options" {
  rest_api_id   = local.api_id
  resource_id   = aws_api_gateway_resource.quick_analyze.id
  http_method   = "OPTIONS"
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "quick_analyze_options" {
  rest_api_id = local.api_id
  resource_id = aws_api_gateway_resource.quick_analyze.id
  http_method = aws_api_gateway_method.quick_analyze_options.http_method
  type        = "MOCK"
  request_templates = { "application/json" = jsonencode({ statusCode = 200 }) }
}

resource "aws_api_gateway_method_response" "quick_analyze_options" {
  rest_api_id = local.api_id
  resource_id = aws_api_gateway_resource.quick_analyze.id
  http_method = aws_api_gateway_method.quick_analyze_options.http_method
  status_code = "200"
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = true
    "method.response.header.Access-Control-Allow-Methods" = true
    "method.response.header.Access-Control-Allow-Origin"  = true
  }
}

resource "aws_api_gateway_integration_response" "quick_analyze_options" {
  rest_api_id = local.api_id
  resource_id = aws_api_gateway_resource.quick_analyze.id
  http_method = aws_api_gateway_method.quick_analyze_options.http_method
  status_code = "200"
  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = "'Content-Type,Authorization'"
    "method.response.header.Access-Control-Allow-Methods" = "'GET,POST,OPTIONS'"
    "method.response.header.Access-Control-Allow-Origin"  = "'*'"
  }
  depends_on = [aws_api_gateway_integration.quick_analyze_options]
}

# ── DELETE /documents/{patientId}/{documentId} (soft delete) ──────────────────
# Note: These resources are commented out due to naming conflicts
# They will be re-enabled after the initial deployment
# resource "aws_api_gateway_resource" "document_patient" {
#   rest_api_id = local.api_id
#   parent_id   = aws_api_gateway_resource.documents.id
#   path_part   = "{patientId}"
# }
#
# resource "aws_api_gateway_resource" "document_id" {
#   rest_api_id = local.api_id
#   parent_id   = aws_api_gateway_resource.document_patient.id
#   path_part   = "{documentId}"
# }
#
# resource "aws_api_gateway_method" "document_delete" {
#   rest_api_id   = local.api_id
#   resource_id   = aws_api_gateway_resource.document_id.id
#   http_method   = "DELETE"
#   authorization = "COGNITO_USER_POOLS"
#   authorizer_id = local.authorizer_id
#   request_parameters = {
#     "method.request.path.patientId"  = true
#     "method.request.path.documentId" = true
#   }
# }
#
# resource "aws_api_gateway_integration" "document_delete" {
#   rest_api_id             = local.api_id
#   resource_id             = aws_api_gateway_resource.document_id.id
#   http_method             = aws_api_gateway_method.document_delete.http_method
#   integration_http_method = "POST"
#   type                    = "AWS_PROXY"
#   uri                     = aws_lambda_function.query.invoke_arn
# }
#
# resource "aws_api_gateway_method" "document_id_options" {
#   rest_api_id   = local.api_id
#   resource_id   = aws_api_gateway_resource.document_id.id
#   http_method   = "OPTIONS"
#   authorization = "NONE"
# }
#
# resource "aws_api_gateway_integration" "document_id_options" {
#   rest_api_id = local.api_id
#   resource_id = aws_api_gateway_resource.document_id.id
#   http_method = aws_api_gateway_method.document_id_options.http_method
#   type        = "MOCK"
#   request_templates = { "application/json" = jsonencode({ statusCode = 200 }) }
# }
#
# resource "aws_api_gateway_method_response" "document_id_options" {
#   rest_api_id = local.api_id
#   resource_id = aws_api_gateway_resource.document_id.id
#   http_method = aws_api_gateway_method.document_id_options.http_method
#   status_code = "200"
#   response_parameters = {
#     "method.response.header.Access-Control-Allow-Headers" = true
#     "method.response.header.Access-Control-Allow-Methods" = true
#     "method.response.header.Access-Control-Allow-Origin"  = true
#   }
# }
#
# resource "aws_api_gateway_integration_response" "document_id_options" {
#   rest_api_id = local.api_id
#   resource_id = aws_api_gateway_resource.document_id.id
#   http_method = aws_api_gateway_method.document_id_options.http_method
#   status_code = "200"
#   response_parameters = {
#     "method.response.header.Access-Control-Allow-Headers" = "'Content-Type,Authorization'"
#     "method.response.header.Access-Control-Allow-Methods" = "'DELETE,OPTIONS'"
#     "method.response.header.Access-Control-Allow-Origin"  = "'*'"
#   }
#   depends_on = [aws_api_gateway_integration.document_id_options]
# }
