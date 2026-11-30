# Jurisprudence

This file states all technical decisions that have been made inside the repo. They should be followed strictly (unless told) for future developments. Any conflict should lead to ask for user feedback for clarification. They are known as "jurisprudence", the french name for "case law".

# Infra

1. `kubernetes_manifest` v `kubectl_manifest`
   Uses kubectl_manifest (not kubernetes_manifest) so the provider tolerates the cluster being unknown at plan time on a fresh apply.
   Example: `infra/cloud/platform.tf`

2. Apps deploy with Helm, the platform with OpenTofu
   Application workloads ship as an in-repo Helm chart (`apps/<app>/chart`) deployed by a GitHub workflow with `helm upgrade --install` on push to `app_<app>_main`. OpenTofu keeps owning the platform (cluster, Traefik, cert-manager, CNPG operator, identity stack). Apps get their database as a CNPG `Cluster` in their own chart.
   Example: `apps/linlin/chart`, `.github/workflows/linlin-cd.yml`
