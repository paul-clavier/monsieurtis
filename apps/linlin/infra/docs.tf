# docs-linlin.monsieurtis.com, hosted by Fern. linlin-cd publishes the pages.

resource "cloudflare_dns_record" "docs" {
  for_each = var.docs_domain == null ? {} : {
    for name, record in {
      "docs-linlin"                     = { type = "CNAME", content = "cname.ferndocs.com" }
      "_cf-custom-hostname.docs-linlin" = { type = "TXT", content = var.docs_domain.ownership }
      "_acme-challenge.docs-linlin"     = { type = "TXT", content = var.docs_domain.certificate }
    } : name => record if record.content != null
  }

  zone_id = var.cloudflare_zone_id
  name    = "${each.key}.monsieurtis.com"
  type    = each.value.type
  content = each.value.type == "TXT" ? "\"${each.value.content}\"" : each.value.content
  ttl     = 1
  proxied = false
}
