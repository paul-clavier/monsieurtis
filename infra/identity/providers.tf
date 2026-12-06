provider "civo" {
  region = var.civo_region
}

# Fetch the cluster's kubeconfig live from Civo rather than reading cloud's
# state. Identity only needs to know the cluster exists by name, keeping the two
# roots loosely coupled (cloud's secrets never enter this pipeline).
#
# The data source finds the cluster's id by name, but its `kubeconfig` comes
# from Civo's cluster list, empty since 2026-12-02. Read it from
# GET /v2/kubernetes/clusters/:id instead, as infra/cloud and linlin-cd do.
data "civo_kubernetes_cluster" "main" {
  name = var.cluster_name
}

data "http" "kubeconfig" {
  url = "https://api.civo.com/v2/kubernetes/clusters/${data.civo_kubernetes_cluster.main.id}?region=${var.civo_region}"
  request_headers = {
    Authorization = "Bearer ${var.civo_token}"
  }

  lifecycle {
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
