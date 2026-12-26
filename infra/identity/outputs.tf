output "issuer" {
  description = "The `iss` of the tokens. Its keys are at /.well-known/jwks.json."
  value       = "https://${local.oauth_host}"
}
