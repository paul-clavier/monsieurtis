# What the two dashboards share. Each app has one name and one color, the same in
# every panel. Green, yellow and red only say good, watch out and bad.

locals {
  # The Prometheus that every Grafana Cloud stack comes with, where the uptime
  # checks and the usage job write.
  uptime_datasource_uid = "grafanacloud-prom"

  datasources = {
    prometheus = { type = "prometheus", uid = local.uptime_datasource_uid }
    google     = { type = "stackdriver", uid = grafana_data_source.metrics.uid }
  }

  # Google's name of a service => ours. The colors stay apart for the color-blind
  # in this order. A new app works without being here, under Google's name.
  services = {
    "identity"       = { name = "Sign-in", color = "#338ced" }
    "kuma-gateway"   = { name = "Kuma", color = "#e76624" }
    "linlin-server"  = { name = "Linlin", color = "#00a888" }
    "tis-gateway"    = { name = "Tis", color = "#d28e05" }
    "hawkeye-server" = { name = "Hawkeye", color = "#e24d8b" }
  }
  status = { good = "#0aac23", warning = "#fbb315", bad = "#dc3c3d", none = "#8e8e8e" }

  # Names and colors, for the panels with a line per app.
  service_overrides = [for id, service in local.services : {
    matcher = { id = "byRegexp", options = "/^${id}$/" }
    properties = [
      { id = "displayName", value = service.name },
      { id = "color", value = { mode = "fixed", fixedColor = service.color } },
    ]
  }]

  # The first line of tiles, all of the same size.
  tile = { reduceOptions = { calcs = ["lastNotNull"] }, graphMode = "none", textMode = "value_and_name", justifyMode = "center", colorMode = "value", wideLayout = false, text = { titleSize = 15, valueSize = 34 } }

  # How a chart draws. Calls come in bursts, with nothing in between: bars and
  # dots say so, a line would invent what is missing.
  draw = {
    bars  = { drawStyle = "bars", fillOpacity = 85, lineWidth = 0, barMaxWidth = 10, stacking = { mode = "normal", group = "A" } }
    dots  = { drawStyle = "points", pointSize = 7 }
    lines = { drawStyle = "line", lineWidth = 2, fillOpacity = 0, showPoints = "auto", pointSize = 6, spanNulls = 1800000 }
  }

  # The panels over time of both dashboards. `legend` is the label that names a
  # line: Grafana ignores `legendFormat` for Google's metrics.
  chart_panels = { for key, chart in merge(local.uptime_charts, local.billing_charts) : key => {
    type        = "timeseries"
    title       = chart.title
    description = chart.description
    datasource  = local.datasources[chart.datasource]
    fieldConfig = {
      defaults = {
        unit        = chart.unit
        min         = 0
        noValue     = try(chart.empty, "Nothing in this period")
        displayName = try("$${__field.labels.${chart.legend}}", chart.title)
        color       = try(chart.color, { mode = "fixed", fixedColor = "#338ced" })
        thresholds  = { mode = "absolute", steps = [{ color = "transparent", value = null }, { color = local.status.bad, value = try(chart.limit, 1000000000000) }] }
        custom = merge(local.draw[chart.draw], {
          axisGridShow    = true
          axisBorderShow  = false
          thresholdsStyle = { mode = can(chart.limit) ? "dashed" : "off" }
          axisSoftMax     = try(chart.soft_max, null)
        })
      }
      overrides = try(chart.overrides, local.service_overrides)
    }
    options = {
      legend  = { showLegend = can(chart.legend), displayMode = "list", placement = "bottom" }
      tooltip = { mode = "multi", sort = "desc", hideZeros = true }
    }
    # Google writes a point a minute: a smaller step would be empty.
    interval = try(chart.interval, "10m")
    # Whatever the dashboard shows: see billing_charts.
    timeFrom = try("${chart.days}d", null)
    # Each data source reads its own fields, and leaves the others.
    targets = [{
      refId     = "A"
      expr      = chart.expr
      queryType = chart.datasource == "google" ? "promQL" : ""
      # Needed: see alerts.tf.
      timeSeriesList = {}
      promQLQuery    = { projectName = try(chart.project, var.project_id), expr = chart.expr, step = "$__interval" }
    }]
  } }
}
