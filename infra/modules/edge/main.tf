# An app's public side, on Cloudflare: its hostnames, the files of its site, and
# the paths that go to a service. The files are free, and never wait for a
# service to start.

locals {
  bindings = concat(
    [{ name = "ROUTES", type = "json", json = jsonencode(var.routes) }],
    var.origin_secret == null ? [] : [{ name = "ORIGIN_SECRET", type = "secret_text", text = var.origin_secret }],
  )
}

# Two resources, as the provider can't decide on `assets` while it plans.
resource "cloudflare_workers_script" "site" {
  count = var.site_directory == null ? 0 : 1

  account_id         = var.cloudflare_account_id
  script_name        = var.name
  content_file       = "${path.module}/worker.js"
  content_sha256     = filesha256("${path.module}/worker.js")
  main_module        = "worker.js"
  compatibility_date = "2026-12-01"
  observability      = { enabled = true }
  bindings           = concat(local.bindings, [{ name = "ASSETS", type = "assets" }])

  assets = {
    directory = var.site_directory
    config = {
      not_found_handling = var.single_page_app ? "single-page-application" : "none"
      html_handling      = "auto-trailing-slash"
      # These paths, before looking for a file.
      run_worker_first = length(var.routes) == 0 ? null : distinct(flatten(var.routes[*].paths))
      headers          = var.site_headers
    }
  }
}

resource "cloudflare_workers_script" "proxy" {
  count = var.site_directory == null ? 1 : 0

  account_id         = var.cloudflare_account_id
  script_name        = var.name
  content_file       = "${path.module}/worker.js"
  content_sha256     = filesha256("${path.module}/worker.js")
  main_module        = "worker.js"
  compatibility_date = "2026-12-01"
  observability      = { enabled = true }
  bindings           = local.bindings
}

# With its DNS record and its certificate.
resource "cloudflare_workers_custom_domain" "this" {
  for_each = toset(var.hostnames)

  account_id = var.cloudflare_account_id
  zone_id    = var.cloudflare_zone_id
  hostname   = each.key
  service    = var.name

  depends_on = [cloudflare_workers_script.site, cloudflare_workers_script.proxy]
}
