# Tailscale exit node — the only address the kube API firewall accepts.
# See the `k8s-api` ingress rule on `civo_firewall.cluster` in cluster.tf for the pinning.
# The tailnet ACL itself lives in `infra/bootstrap/tailscale.tf` so tag changes
# can be applied by the operator before any CI run depends on them.

################################
#       TAILNET CONFIG.        #
################################

# Single-use, preauthorized key consumed by the VPS during cloud-init.
# It is used so the VPS can join the tailscale network.
# Short expiry because the VPS reads it within seconds of boot; if the
# Tofu state file ever leaks, the window of exposure is bounded.
# Uses TAILSCALE_OAUTH_CLIENT_ID / TAILSCALE_OAUTH_CLIENT_SECRET / TAILSCALE_TAILNET under the hood
resource "tailscale_tailnet_key" "exit_node" {
  reusable      = false
  ephemeral     = false
  preauthorized = true
  description   = "${var.cluster_name}-exit bootstrap key"
  tags          = ["tag:monsieurtis"]
  expiry        = 3600
}

################################
#         EXIT NODE.           #
################################

resource "civo_ssh_key" "admin" {
  name       = "${var.cluster_name}-admin"
  public_key = var.admin_ssh_public_key
}

# Default-deny except UDP/41641 for Tailscale direct connections. Without
# this, peers fall back to DERP relays — works but slower. No public SSH;
# admin access goes through Tailscale SSH on the tailnet.
resource "civo_firewall" "exit_node" {
  name                 = "${var.cluster_name}-exit-fw"
  create_default_rules = false

  ingress_rule {
    label      = "tailscale"
    protocol   = "udp"
    port_range = "41641"
    cidr       = ["0.0.0.0/0"]
    action     = "allow"
  }
}

data "civo_disk_image" "debian" {
  filter {
    key    = "name"
    values = ["debian-12"]
  }
}

resource "civo_instance" "exit_node" {
  hostname    = "${var.cluster_name}-exit"
  size        = var.exit_node_size
  disk_image  = element(data.civo_disk_image.debian.diskimages, 0).id
  firewall_id = civo_firewall.exit_node.id
  sshkey_id   = civo_ssh_key.admin.id
  notes       = "Tailscale exit node — gates kube API access."

  script = templatefile("${path.module}/cloud-init.sh.tftpl", {
    tailscale_auth_key = tailscale_tailnet_key.exit_node.key
  })

  # cloud-init only runs once on first boot; do not recreate the VPS
  # when the (single-use) auth key rotates in state.
  # `volume_type`: Civo reports "standard" while the config leaves it unset,
  # so every plan showed an in-place change. Any pending change here defers the
  # kubeconfig read in providers.tf (cluster -> firewall -> exit node) and
  # leaves the kubernetes providers without a config at plan time.
  lifecycle {
    ignore_changes = [script, volume_type]
  }
}
