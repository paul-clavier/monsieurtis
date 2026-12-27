# "Uptime and performance": is everything fine, then who calls, how fast it
# answers, and the logs.

locals {
  uptime_charts = {
    calls = {
      title       = "Calls, by app"
      description = "How many calls each app answered. A call can be a page, a picture, or a program asking for something."
      datasource  = "google", unit = "short", draw = "bars", legend = "service_name"
      expr        = "sum by (service_name) (increase(run_googleapis_com:request_count{${local.run_service}}[$__interval]))"
    }
    results = {
      title       = "Calls, by result"
      description = "Refused: the caller asked for something that isn't there or isn't allowed. That is often a robot, and normal. Failed: our fault."
      datasource  = "google", unit = "short", draw = "bars", legend = "result"
      expr = join(" or ", [for result, classes in { Answered = "[123]xx", Refused = "4xx", Failed = "5xx" } :
        "label_replace(sum(increase(run_googleapis_com:request_count{${local.run_service}, response_code_class=~\"${classes}\"}[$__interval])), \"result\", \"${result}\", \"\", \"\")"
      ])
      overrides = [for name, color in { Answered = local.status.none, Refused = local.status.warning, Failed = local.status.bad } : {
        matcher    = { id = "byName", options = name }
        properties = [{ id = "color", value = { mode = "fixed", fixedColor = color } }]
      }]
    }
    answer = {
      title       = "Answer time"
      description = "95 calls out of 100 were answered faster than this, once the app is awake."
      datasource  = "google", unit = "ms", draw = "dots", legend = "service_name"
      expr        = "histogram_quantile(0.95, sum by (service_name, le) (increase(run_googleapis_com:request_latencies_bucket{${local.run_service}}[$__interval])))"
    }
    start = {
      title       = "Wake-up time"
      description = "An app sleeps when nobody uses it. The first visitor waits this much longer."
      datasource  = "google", unit = "ms", draw = "dots", legend = "service_name"
      expr        = "histogram_quantile(0.95, sum by (service_name, le) (increase(run_googleapis_com:container_startup_latencies_bucket{${local.run_service}}[$__interval])))"
    }
    memory = {
      title       = "Memory used"
      description = "Of what each app may use. At 100% it is stopped and starts again. An email is sent above 90%, the dashed line."
      datasource  = "google", unit = "percentunit", draw = "lines", legend = "service_name", limit = 0.9, soft_max = 1
      expr        = "max by (service_name) (histogram_quantile(0.99, sum by (service_name, container_name, le) (increase(run_googleapis_com:container_memory_utilizations_bucket{${local.run_service}}[$__interval]))))"
    }
    queue = {
      title       = "Kuma: tasks waiting"
      description = "Routines waiting for their turn. It should go back to 0."
      datasource  = "google", unit = "short", draw = "lines", soft_max = 5, empty = "No task waiting"
      expr        = "sum(max by (queue_id) (cloudtasks_googleapis_com:queue_depth))"
    }
  }

  # Each of `var.uptime_checks` => its name.
  site_names = { homepage = "Homepage", ennies = "Ennies", hawkeye = "Hawkeye", kuma = "Kuma", linlin = "Linlin" }
  site_overrides = [for job, name in local.site_names : {
    matcher = { id = "byRegexp", options = "/^${job}$/" }, properties = [{ id = "displayName", value = name }]
  }]

  job_count = "run_googleapis_com:job_completed_execution_count"

  # The menus above the dashboard. They only filter the logs.
  log_menus = {
    app   = { label = "Logs of", options = { "All apps" = ".*", "Sign-in" = "identity", "Kuma" = "kuma", "Linlin" = "linlin", "Hawkeye" = "hawkeye", "Tis" = "tis" }, default = "All apps" }
    level = { label = "Log level", options = { "Everything" = "DEFAULT", "Warnings and errors" = "WARNING", "Errors" = "ERROR" }, default = "Everything" }
  }

  uptime_dashboard = {
    uid           = "monsieurtis-overview"
    title         = "Uptime and performance"
    description   = "Is everything fine, who calls, how fast it answers, and the logs."
    tags          = ["monsieurtis"]
    timezone      = "browser"
    time          = { from = "now-24h", to = "now" }
    schemaVersion = 39
    graphTooltip  = 1 # The same moment, in every chart.
    links         = [{ type = "link", title = "Billing", icon = "external link", url = "/d/monsieurtis-billing", targetBlank = false }]
    templating = { list = [for name, menu in local.log_menus : {
      name    = name
      label   = menu.label
      type    = "custom"
      query   = join(",", [for text, value in menu.options : "${text} : ${value}"])
      options = [for text, value in menu.options : { text = text, value = value, selected = text == menu.default }]
      current = { text = menu.default, value = menu.options[menu.default] }
    }] }
    panels = concat(
      [
        {
          id          = 1
          type        = "stat"
          title       = "Sites"
          description = "Opened from Frankfurt every 5 minutes."
          datasource  = local.datasources.prometheus
          gridPos     = { x = 0, y = 0, w = 8, h = 5 }
          fieldConfig = {
            defaults = {
              displayName = "$${__field.labels.job}"
              noValue     = "No check"
              mappings = [{ type = "value", options = {
                "0" = { text = "✕ Down", color = local.status.bad }
                "1" = { text = "✓ Up", color = local.status.good }
              } }]
            }
            overrides = local.site_overrides
          }
          options = local.tile
          targets = [{ refId = "A", expr = "max by (job) (last_over_time(probe_success[11m]))", instant = true, range = false }]
        },
        {
          id          = 2
          type        = "alertlist"
          title       = "Alerts"
          description = "What is wrong now, and was sent by email. Empty is good."
          gridPos     = { x = 8, y = 0, w = 5, h = 5 }
          options = {
            viewMode    = "list", groupMode = "default", groupBy = [], maxItems = 10, sortOrder = 1, dashboardAlerts = false
            alertName   = "", alertInstanceLabelFilter = "", showInactiveAlerts = false
            folder      = { uid = grafana_folder.monsieurtis.uid, title = grafana_folder.monsieurtis.title }
            stateFilter = { firing = true, error = true, noData = true, pending = false, recovering = false, normal = false }
          }
        },
        {
          id          = 3
          type        = "stat"
          title       = "Failed calls"
          description = "Calls that an app failed to answer, in the period chosen above. An email is sent from 3 in 25 minutes."
          datasource  = local.datasources.google
          gridPos     = { x = 13, y = 0, w = 3, h = 5 }
          fieldConfig = {
            defaults = {
              unit       = "short", decimals = 0
              color      = { mode = "thresholds" }
              thresholds = { mode = "absolute", steps = [{ color = local.status.good, value = null }, { color = local.status.warning, value = 1 }, { color = local.status.bad, value = 10 }] }
            }
            overrides = []
          }
          options  = merge(local.tile, { reduceOptions = { calcs = ["sum"] }, textMode = "value" })
          interval = "10m"
          targets = [{
            refId       = "A", queryType = "promQL", timeSeriesList = {}
            promQLQuery = { projectName = var.project_id, step = "$__interval", expr = "sum(increase(run_googleapis_com:request_count{${local.run_service}, response_code_class=\"5xx\"}[$__interval])) or vector(0)" }
          }]
        },
        {
          id          = 4
          type        = "stat"
          title       = "Last backup"
          description = "Time since the last backup of each database that worked. They run every night, and an email is sent after 26 hours without one. Hawkeye's runs on Mondays: 8 days."
          datasource  = local.datasources.google
          gridPos     = { x = 16, y = 0, w = 8, h = 5 }
          fieldConfig = {
            defaults = {
              unit        = "s", decimals = 0
              displayName = "$${__field.labels.job_name}"
              color       = { mode = "thresholds" }
              thresholds  = { mode = "absolute", steps = [{ color = local.status.good, value = null }, { color = local.status.bad, value = 93600 }] }
            }
            # Red from when the email is sent: see alerts.tf.
            overrides = [for job, look in { identity = ["Sign-in", 26], kuma = ["Kuma", 26], linlin = ["Linlin", 26], hawkeye = ["Hawkeye", 8 * 24] } : {
              matcher = { id = "byRegexp", options = "/^${job}-backup$/" }
              properties = [
                { id = "displayName", value = look[0] },
                { id = "thresholds", value = { mode = "absolute", steps = [{ color = local.status.good, value = null }, { color = local.status.bad, value = look[1] * 3600 }] } },
              ]
            }]
          }
          options = local.tile
          # Only the latest number counts, whatever the dashboard's dates.
          timeFrom         = "1h"
          hideTimeOverride = true
          interval         = "10m"
          targets = [{
            refId       = "A", queryType = "promQL", timeSeriesList = {}
            promQLQuery = { projectName = var.project_id, step = "$__interval", expr = "time() - max by (job_name) (max_over_time(timestamp(increase(${local.job_count}{result=\"succeeded\", job_name=~\".+-backup\"}[10m]) > 0)[9d:10m]))" }
          }]
        },
        {
          id          = 5
          type        = "state-timeline"
          title       = "Sites, over time"
          description = "Red is a time when the site didn't open. Empty is before the checks began."
          datasource  = local.datasources.prometheus
          gridPos     = { x = 0, y = 5, w = 12, h = 6 }
          fieldConfig = {
            defaults = {
              displayName = "$${__field.labels.job}"
              custom      = { fillOpacity = 80, lineWidth = 0 }
              mappings = [{ type = "value", options = {
                "0" = { text = "Down", color = local.status.bad }
                "1" = { text = "Up", color = local.status.good }
              } }]
            }
            overrides = local.site_overrides
          }
          options  = { showValue = "never", rowHeight = 0.6, mergeValues = true, legend = { showLegend = false }, tooltip = { mode = "single" } }
          interval = "5m"
          targets  = [{ refId = "A", expr = "max by (job) (probe_success)" }]
        },
        {
          id          = 6
          type        = "status-history"
          title       = "Jobs"
          description = "Green: it worked. Red: it failed. The backups at night, the setup of a deploy, and the reading of the costs every 6 hours."
          datasource  = local.datasources.google
          gridPos     = { x = 12, y = 5, w = 12, h = 6 }
          fieldConfig = {
            defaults = {
              displayName = "$${__field.labels.job_name}"
              custom      = { fillOpacity = 90, lineWidth = 0 }
              mappings = [{ type = "value", options = {
                "0" = { text = "Did not run", color = "transparent" }
                "1" = { text = "Worked", color = local.status.good }
                "2" = { text = "Failed", color = local.status.bad }
              } }]
            }
            overrides = [for job, name in {
              "identity-backup" = "Sign-in backup", "kuma-backup" = "Kuma backup", "linlin-backup" = "Linlin backup"
              "hawkeye-backup"  = "Hawkeye backup", "hawkeye-import" = "Hawkeye import", "hawkeye-refresh" = "Hawkeye refresh"
              "identity-setup"  = "Sign-in deploy", "kuma-gateway-migrate" = "Kuma deploy", "linlin-server-migrate" = "Linlin deploy", "hawkeye-server-migrate" = "Hawkeye deploy"
              "usage"           = "Costs and usage"
            } : { matcher = { id = "byRegexp", options = "/^${job}$/" }, properties = [{ id = "displayName", value = name }] }]
          }
          options  = { showValue = "never", rowHeight = 0.8, colWidth = 0.9, legend = { showLegend = false }, tooltip = { mode = "single" } }
          interval = "15m"
          targets = [{
            refId = "A", queryType = "promQL", timeSeriesList = {}
            # 2 if one failed, or else 1, and 0 without any: the hours must follow each other.
            promQLQuery = { projectName = var.project_id, step = "$__interval", expr = "(sum by (job_name) (increase(${local.job_count}{result=\"failed\"}[$__interval])) > 0) * 0 + 2 or (sum by (job_name) (increase(${local.job_count}{result=\"succeeded\"}[$__interval])) > 0) * 0 + 1 or sum by (job_name) (increase(${local.job_count}[1d])) * 0" }
          }]
        },
      ],
      [for i, title in ["Traffic", "Speed", "Resources"] : {
        id = 100 + i, type = "row", title = title, collapsed = false, panels = [], gridPos = { x = 0, y = 11 + i * 9, w = 24, h = 1 }
      }],
      [for i, key in ["calls", "results", "answer", "start", "memory", "queue"] : merge(local.chart_panels[key], {
        id = 10 + i, gridPos = { x = i % 2 * 12, y = 12 + floor(i / 2) * 9, w = 12, h = 8 }
      })],
      # Services and jobs, those of new apps too. Not what Google notes of deploys.
      [
        { id = 103, type = "row", title = "Logs", collapsed = false, panels = [], gridPos = { x = 0, y = 38, w = 24, h = 1 } },
        {
          id            = 50
          type          = "logs"
          title         = "Logs: $${app:text}, the latest 500"
          description   = "Choose the app and the level with the menus at the top of the page. Click a line for its details."
          datasource    = { type = "googlecloud-logging-datasource", uid = grafana_data_source.logs.uid }
          gridPos       = { x = 0, y = 39, w = 24, h = 16 }
          maxDataPoints = 500
          options = {
            showTime = true, wrapLogMessage = false, prettifyLogMessage = false, enableLogDetails = true, sortOrder = "Descending"
            # A call has no text, only these.
            displayedFields = ["___LOG_LINE_BODY___", "httpRequest.status", "httpRequest.request_method", "httpRequest.request_url"]
          }
          targets = [{
            refId     = "A"
            projectId = var.project_id
            queryText = "(resource.type=\"cloud_run_revision\" OR resource.type=\"cloud_run_job\") (resource.labels.service_name=~\"^$app\" OR resource.labels.job_name=~\"^$app\") severity>=$level NOT logName:\"cloudaudit.googleapis.com\""
          }]
        },
      ],
    )
  }
}

resource "grafana_dashboard" "uptime" {
  provider = grafana.stack
  folder   = grafana_folder.monsieurtis.uid

  # No automatic refresh: each one reads from Google's free million.
  config_json = jsonencode(local.uptime_dashboard)
}
