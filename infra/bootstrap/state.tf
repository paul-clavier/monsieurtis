# Where every root keeps its state, this one included.

resource "cloudflare_r2_bucket" "state" {
  account_id = var.cloudflare_account_id
  name       = "tofu-state"
  location   = "weur"

  lifecycle { prevent_destroy = true }
}

data "cloudflare_account_api_token_permission_groups_list" "all" {
  account_id = var.cloudflare_account_id
}

resource "cloudflare_account_token" "state" {
  account_id = var.cloudflare_account_id
  name       = "tofu-state"
  policies = [{
    effect = "allow"
    permission_groups = [
      for group in data.cloudflare_account_api_token_permission_groups_list.all.result :
      { id = group.id } if group.name == "Workers R2 Storage Bucket Item Write"
    ]
    resources = jsonencode({
      "com.cloudflare.edge.r2.bucket.${var.cloudflare_account_id}_default_${cloudflare_r2_bucket.state.name}" = "*"
    })
  }]
}
