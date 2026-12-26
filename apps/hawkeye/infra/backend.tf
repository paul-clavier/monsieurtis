# On R2. Its address holds the account's id: AWS_ENDPOINT_URL_S3, with the keys
# in AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY (`make tofu-login`).
terraform {
  backend "s3" {
    bucket                      = "tofu-state"
    key                         = "apps/hawkeye/terraform.tfstate"
    region                      = "auto"
    use_lockfile                = true
    use_path_style              = true
    skip_credentials_validation = true
    skip_region_validation      = true
    skip_metadata_api_check     = true
    skip_requesting_account_id  = true
    skip_s3_checksum            = true
  }
}
