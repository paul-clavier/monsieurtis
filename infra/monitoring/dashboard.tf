locals {
  # The Prometheus that every Grafana Cloud stack comes with, where the uptime
  # checks write.
  uptime_datasource_uid = "grafanacloud-prom"

  # In reading order, two per row.
  panels = [
    { title = "Calls", unit = "short", legend = "{{service_name}} {{response_code_class}}", expr = "sum by (service_name, response_code_class) (increase(run_googleapis_com:request_count{${local.run_service}}[$__interval]))" },
    { title = "Answer time (p95, without the start)", unit = "ms", legend = "{{service_name}}", expr = "histogram_quantile(0.95, sum by (service_name, le) (increase(run_googleapis_com:request_latencies_bucket{${local.run_service}}[$__interval])))" },
    { title = "Memory (p99)", unit = "percentunit", legend = "{{service_name}} {{container_name}}", expr = "histogram_quantile(0.99, sum by (service_name, container_name, le) (increase(run_googleapis_com:container_memory_utilizations_bucket{${local.run_service}}[$__interval])))" },
    { title = "Time up, that counts for the free tier", unit = "s", legend = "{{service_name}}", expr = "sum by (service_name) (increase(run_googleapis_com:container_billable_instance_time{${local.run_service}}[$__interval]))" },
    { title = "Jobs", unit = "short", legend = "{{job_name}} {{result}}", expr = "sum by (job_name, result) (increase(run_googleapis_com:job_completed_execution_count[$__interval]))" },
    { title = "Kuma: tasks that wait", unit = "short", legend = "{{queue_id}}", expr = "max by (queue_id) (cloudtasks_googleapis_com:queue_depth)" },
  ]
}

resource "grafana_dashboard" "overview" {
  provider = grafana.stack
  folder   = grafana_folder.monsieurtis.uid

  # No automatic refresh: each one reads from Google's free million.
  config_json = jsonencode({
    uid           = "monsieurtis-overview"
    title         = "MonsieurTis overview"
    timezone      = "browser"
    time          = { from = "now-24h", to = "now" }
    schemaVersion = 39
    panels = concat(
      [{
        id          = 1
        type        = "state-timeline"
        title       = "Sites, opened from outside"
        datasource  = { type = "prometheus", uid = local.uptime_datasource_uid }
        gridPos     = { x = 0, y = 0, w = 24, h = 5 }
        fieldConfig = { defaults = { unit = "bool_on_off", min = 0, max = 1 }, overrides = [] }
        interval    = "5m"
        targets     = [{ refId = "A", expr = "max by (job) (probe_success)", legendFormat = "{{job}}" }]
      }],
      [for i, p in local.panels : {
        id          = i + 2
        type        = "timeseries"
        title       = p.title
        datasource  = { type = "stackdriver", uid = grafana_data_source.metrics.uid }
        gridPos     = { x = i % 2 * 12, y = 5 + floor(i / 2) * 8, w = 12, h = 8 }
        fieldConfig = { defaults = { unit = p.unit, min = 0, custom = { drawStyle = "bars", fillOpacity = 60 } }, overrides = [] }
        # Google writes a point a minute: a smaller step would be empty.
        interval = "10m"
        targets = [{
          refId        = "A"
          queryType    = "promQL"
          legendFormat = p.legend
          # Needed: see alerts.tf.
          timeSeriesList = {}
          promQLQuery    = { projectName = var.project_id, expr = p.expr, step = "$__interval" }
        }]
      }],
    )
  })
}
