provider "civo" {
  region = var.civo_region
}

provider "cloudflare" {
  api_token = var.cloudflare_api_token
}

# Reads TAILSCALE_OAUTH_CLIENT_ID / TAILSCALE_OAUTH_CLIENT_SECRET / TAILSCALE_TAILNET
# from the environment.
provider "tailscale" {}

# Read the kubeconfig with GET /v2/kubernetes/clusters/:id.
#
# - Not the resource's own `kubeconfig`: it is only kept in state with
#   `write_kubeconfig = true`, and right after creation Civo can return it
#   empty.
# - Not `data "civo_kubernetes_cluster"`: the provider looks clusters up in
#   the cluster list, which returns `kubeconfig: null` since 2026-12-02 (same
#   as the linlin CD fix).
#
# The id is known from state on every run but the first, so this reads at plan
# time; on a fresh cluster it is deferred until the cluster exists.
data "http" "kubeconfig" {
  url = "https://api.civo.com/v2/kubernetes/clusters/${civo_kubernetes_cluster.main.id}?region=${var.civo_region}"
  request_headers = {
    Authorization = "Bearer ${var.civo_token}"
  }

  lifecycle {
    postcondition {
      condition     = self.status_code == 200 && try(jsondecode(self.response_body).kubeconfig, null) != null
      error_message = "Civo returned no kubeconfig for cluster ${civo_kubernetes_cluster.main.name} (HTTP ${self.status_code})."
    }
  }
}

locals {
  kubeconfig = yamldecode(jsondecode(data.http.kubeconfig.response_body).kubeconfig)
  cluster    = local.kubeconfig.clusters[0].cluster
  user       = local.kubeconfig.users[0].user
}

provider "kubernetes" {
  host                   = local.cluster.server
  client_certificate     = base64decode(local.user["client-certificate-data"])
  client_key             = base64decode(local.user["client-key-data"])
  cluster_ca_certificate = base64decode(local.cluster["certificate-authority-data"])
}

provider "helm" {
  kubernetes {
    host                   = local.cluster.server
    client_certificate     = base64decode(local.user["client-certificate-data"])
    client_key             = base64decode(local.user["client-key-data"])
    cluster_ca_certificate = base64decode(local.cluster["certificate-authority-data"])
  }
}

# `load_config_file = false` prevents the provider from falling back to
# ~/.kube/config when the inline config is unknown at plan time.
provider "kubectl" {
  host                   = local.cluster.server
  client_certificate     = base64decode(local.user["client-certificate-data"])
  client_key             = base64decode(local.user["client-key-data"])
  cluster_ca_certificate = base64decode(local.cluster["certificate-authority-data"])
  load_config_file       = false
}
