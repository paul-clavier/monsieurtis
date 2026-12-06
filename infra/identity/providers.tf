# Fetch the cluster's kubeconfig live from Civo rather than reading cloud's
# state. Identity only needs to know the cluster exists by name, keeping the two
# roots loosely coupled (cloud's secrets never enter this pipeline).
#
# Two plain API calls instead of `data "civo_kubernetes_cluster"`: the provider
# reads clusters from the cluster list, which returns `kubeconfig: null` since
# 2026-12-02. The list still gives the id; GET /clusters/:id gives the
# kubeconfig (same fix as infra/cloud and the linlin CD).
locals {
  civo_api     = "https://api.civo.com/v2/kubernetes/clusters"
  civo_headers = { Authorization = "Bearer ${var.civo_token}" }
}

data "http" "clusters" {
  url             = "${local.civo_api}?region=${var.civo_region}&per_page=100"
  request_headers = local.civo_headers

  lifecycle {
    postcondition {
      condition     = self.status_code == 200
      error_message = "Civo cluster list returned HTTP ${self.status_code}."
    }
  }
}

locals {
  cluster_id = one([
    for c in jsondecode(data.http.clusters.response_body).items : c.id if c.name == var.cluster_name
  ])
}

data "http" "kubeconfig" {
  url             = "${local.civo_api}/${local.cluster_id}?region=${var.civo_region}"
  request_headers = local.civo_headers

  lifecycle {
    precondition {
      condition     = local.cluster_id != null
      error_message = "No Civo cluster named ${var.cluster_name} in ${var.civo_region}."
    }
    postcondition {
      condition     = self.status_code == 200 && try(jsondecode(self.response_body).kubeconfig, null) != null
      error_message = "Civo returned no kubeconfig for cluster ${var.cluster_name} (HTTP ${self.status_code})."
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
  kubernetes = {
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

# alekc fork — same connection, see versions.tf for why both exist.
provider "alekc" {
  host                   = local.cluster.server
  client_certificate     = base64decode(local.user["client-certificate-data"])
  client_key             = base64decode(local.user["client-key-data"])
  cluster_ca_certificate = base64decode(local.cluster["certificate-authority-data"])
  load_config_file       = false
}
