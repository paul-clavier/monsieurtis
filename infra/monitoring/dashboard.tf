locals {
  # The Prometheus that every Grafana Cloud stack comes with, where the uptime
  # checks write.
  uptime_datasource_uid = "grafanacloud-prom"

  # `legend`: the labels that name each line. Grafana ignores `legendFormat` for
  # Google's metrics, so it goes through `displayName`.

  # One number, or one per app.
  summaries = {
    free_hours  = { title = "Sign-in: free hours used, last 30 days", unit = "percentunit", type = "gauge", max = 1, red = 0.75, legend = [], expr = "sum(increase(run_googleapis_com:container_billable_instance_time{${local.run_service}, service_name=\"identity\"}[30d])) / 240000" }
    last_backup = { title = "Since the last backup", unit = "s", type = "stat", max = null, red = 93600, legend = ["job_name"], expr = "time() - max by (job_name) (max_over_time(timestamp(increase(run_googleapis_com:job_completed_execution_count{result=\"succeeded\", job_name=~\".+-backup\"}[10m]) > 0)[7d:10m]))" }
  }

  # Across the providers: usage.tf. They only change every 6 hours. Each one is
  # shown as it is now, then over time.
  usage = [
    { title = "Costs this month", type = "stat", unit = "short", max = null, red = 1, legend = ["provider", "kind", "currency"], expr = "last_over_time(provider_cost[13h])" },
    { title = "Free plans: used this month", type = "bargauge", unit = "percentunit", max = 1, red = 0.75, legend = ["provider", "name", "resource"], expr = "sort_desc(last_over_time(provider_free_used[13h]))" },
  ]

  # In reading order, two per row.
  performance = [
    { title = "Calls", unit = "short", legend = ["service_name", "response_code_class"], expr = "sum by (service_name, response_code_class) (increase(run_googleapis_com:request_count{${local.run_service}}[$__interval]))" },
    { title = "Answer time (p95, without the start)", unit = "ms", legend = ["service_name"], expr = "histogram_quantile(0.95, sum by (service_name, le) (increase(run_googleapis_com:request_latencies_bucket{${local.run_service}}[$__interval])))" },
    { title = "Time to start (p95), for the first visitor", unit = "ms", legend = ["service_name"], expr = "histogram_quantile(0.95, sum by (service_name, le) (increase(run_googleapis_com:container_startup_latencies_bucket{${local.run_service}}[$__interval])))" },
    { title = "Memory (p99)", unit = "percentunit", legend = ["service_name"], expr = "histogram_quantile(0.99, sum by (service_name, container_name, le) (increase(run_googleapis_com:container_memory_utilizations_bucket{${local.run_service}}[$__interval])))" },
    { title = "Jobs", unit = "short", legend = ["job_name", "result"], expr = "sum by (job_name, result) (increase(run_googleapis_com:job_completed_execution_count[$__interval]))" },
    { title = "Kuma: tasks that wait", unit = "short", legend = ["queue_id"], expr = "max by (queue_id) (cloudtasks_googleapis_com:queue_depth)" },
  ]

  time_up = { title = "Time up, that counts for the free tier", unit = "s", legend = ["service_name"], expr = "sum by (service_name) (increase(run_googleapis_com:container_billable_instance_time{${local.run_service}}[$__interval]))" }

  # The menus above the dashboard. They only filter the logs.
  log_menus = {
    app   = { label = "Logs of", options = { "All apps" = ".*", "identity" = "identity", "kuma" = "kuma", "linlin" = "linlin" }, default = "All apps" }
    level = { label = "Level", options = { "Everything" = "DEFAULT", "Warnings and errors" = "WARNING", "Errors" = "ERROR" }, default = "Everything" }
  }

  # The panels that read Google's metrics, without their place.
  summary_panels = { for key, p in local.summaries : key => {
    type       = p.type
    title      = p.title
    datasource = { type = "stackdriver", uid = grafana_data_source.metrics.uid }
    fieldConfig = {
      defaults = {
        unit        = p.unit, min = 0, max = p.max, decimals = 1
        displayName = join(" ", [for label in p.legend : "$${__field.labels.${label}}"])
        thresholds  = { mode = "absolute", steps = [{ color = "green", value = null }, { color = "red", value = p.red }] }
      }
      overrides = []
    }
    options = { reduceOptions = { calcs = ["lastNotNull"] } }
    # Only the latest number counts, whatever the dashboard's dates.
    timeFrom = "1h"
    interval = "10m"
    targets = [{
      refId          = "A"
      queryType      = "promQL"
      timeSeriesList = {}
      promQLQuery    = { projectName = var.project_id, expr = p.expr, step = "$__interval" }
    }]
  } }
  chart_panels = [for p in concat(local.performance, [local.time_up]) : {
    type       = "timeseries"
    title      = p.title
    datasource = { type = "stackdriver", uid = grafana_data_source.metrics.uid }
    fieldConfig = {
      defaults = {
        unit        = p.unit, min = 0
        displayName = join(" ", [for label in p.legend : "$${__field.labels.${label}}"])
        # A job runs once in a while, and a bar alone fills the panel: it
        # gets points, and the others narrow bars.
        custom = p.title == "Jobs" ? { drawStyle = "points", pointSize = 10, fillOpacity = 0 } : { drawStyle = "bars", pointSize = 5, fillOpacity = 60, barMaxWidth = 8 }
      }
      overrides = []
    }
    # Google writes a point a minute: a smaller step would be empty.
    interval = "10m"
    targets = [{
      refId     = "A"
      queryType = "promQL"
      # Needed: see alerts.tf.
      timeSeriesList = {}
      promQLQuery    = { projectName = var.project_id, expr = p.expr, step = "$__interval" }
    }]
  }]
}

moved {
  from = grafana_dashboard.overview
  to   = grafana_dashboard.uptime
}

resource "grafana_dashboard" "uptime" {
  provider = grafana.stack
  folder   = grafana_folder.monsieurtis.uid

  # No automatic refresh: each one reads from Google's free million.
  config_json = jsonencode({
    uid           = "monsieurtis-overview"
    title         = "Uptime and performance"
    timezone      = "browser"
    time          = { from = "now-24h", to = "now" }
    schemaVersion = 39
    templating = { list = [for name, menu in local.log_menus : {
      name    = name
      label   = menu.label
      type    = "custom"
      query   = join(",", [for text, value in menu.options : "${text} : ${value}"])
      options = [for text, value in menu.options : { text = text, value = value, selected = text == menu.default }]
      current = { text = menu.default, value = menu.options[menu.default] }
    }] }
    panels = concat(
      [{
        id         = 1
        type       = "state-timeline"
        title      = "Sites, opened from outside"
        datasource = { type = "prometheus", uid = local.uptime_datasource_uid }
        gridPos    = { x = 0, y = 0, w = 24, h = 5 }
        fieldConfig = {
          defaults = {
            mappings = [{ type = "value", options = {
              "0" = { text = "Down", color = "red" }
              "1" = { text = "Up", color = "green" }
            } }]
          }
          overrides = []
        }
        interval = "5m"
        targets  = [{ refId = "A", expr = "max by (job) (probe_success)", legendFormat = "{{job}}" }]
      }],
      [merge(local.summary_panels.last_backup, { id = 2, gridPos = { x = 0, y = 5, w = 24, h = 6 } })],
      [for i, panel in slice(local.chart_panels, 0, length(local.performance)) : merge(panel, {
        id = i + 10, gridPos = { x = i % 2 * 12, y = 11 + floor(i / 2) * 8, w = 12, h = 8 }
      })],
      # Services and jobs, those of new apps too. Not what Google notes of deploys.
      [{
        id            = 50
        type          = "logs"
        title         = "Logs: $app, the latest 500"
        datasource    = { type = "googlecloud-logging-datasource", uid = grafana_data_source.logs.uid }
        gridPos       = { x = 0, y = 11 + ceil(length(local.performance) / 2) * 8, w = 24, h = 16 }
        maxDataPoints = 500
        options = {
          showTime = true, wrapLogMessage = true, enableLogDetails = true, sortOrder = "Descending"
          # A call has no text, only these.
          displayedFields = ["___LOG_LINE_BODY___", "httpRequest.status", "httpRequest.request_method", "httpRequest.request_url"]
        }
        targets = [{
          refId     = "A"
          projectId = var.project_id
          queryText = "(resource.type=\"cloud_run_revision\" OR resource.type=\"cloud_run_job\") (resource.labels.service_name=~\"^$app\" OR resource.labels.job_name=~\"^$app\") severity>=$level NOT logName:\"cloudaudit.googleapis.com\""
        }]
      }],
    )
  })
}

resource "grafana_dashboard" "billing" {
  provider = grafana.stack
  folder   = grafana_folder.monsieurtis.uid

  config_json = jsonencode({
    uid           = "monsieurtis-billing"
    title         = "Billing"
    timezone      = "browser"
    time          = { from = "now-30d", to = "now" }
    schemaVersion = 39
    panels = concat(
      [for i, p in local.usage : {
        id         = i + 10
        type       = p.type
        title      = p.title
        datasource = { type = "prometheus", uid = local.uptime_datasource_uid }
        gridPos    = { x = i * 12, y = 0, w = 12, h = 9 }
        fieldConfig = {
          defaults = {
            unit        = p.unit, min = 0, max = p.max, decimals = p.unit == "short" ? 2 : 1
            displayName = join(" ", [for label in p.legend : "$${__field.labels.${label}}"])
            thresholds  = { mode = "absolute", steps = [{ color = "green", value = null }, { color = "red", value = p.red }] }
          }
          # A budget isn't spent.
          overrides = [{ matcher = { id = "byRegexp", options = "/budget|before credits/" }, properties = [{ id = "color", value = { mode = "fixed", fixedColor = "text" } }] }]
        }
        options = { reduceOptions = { calcs = ["lastNotNull"] }, orientation = "horizontal", graphMode = "none", displayMode = "basic" }
        targets = [{ refId = "A", expr = p.expr, instant = true, range = false }]
      }],
      [for i, p in local.usage : {
        id         = i + 20
        type       = "timeseries"
        title      = "${p.title}, over time"
        datasource = { type = "prometheus", uid = local.uptime_datasource_uid }
        gridPos    = { x = i * 12, y = 9, w = 12, h = 8 }
        fieldConfig = {
          defaults = {
            unit        = p.unit, min = 0
            displayName = join(" ", [for label in p.legend : "$${__field.labels.${label}}"])
          }
          overrides = []
        }
        targets = [{ refId = "A", expr = replace(p.expr, "13h", "7h") }]
      }],
      [
        merge(local.summary_panels.free_hours, { id = 30, gridPos = { x = 0, y = 17, w = 12, h = 8 } }),
        merge(local.chart_panels[length(local.performance)], { id = 31, gridPos = { x = 12, y = 17, w = 12, h = 8 } }),
      ],
    )
  })
}
