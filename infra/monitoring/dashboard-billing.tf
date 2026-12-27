# "Billing": is anything paid, how close the free plans are to their limit, and
# where it is going. The numbers come from usage.tf, every 6 hours.

locals {
  awake = "run_googleapis_com:container_billable_instance_time{${local.run_service}}"

  # A chart per day has `days`: it always shows 30 of them. In the last hour, it
  # would be a single bar, of a whole day, at a time that means nothing.
  billing_charts = {
    google_cost = {
      title       = "Google: billed since the 1st"
      description = "The total of the month, as Google counts it. It starts again at 0 on the 1st."
      datasource  = "prometheus", unit = "currencyEUR", draw = "lines", interval = "1h", empty = "No numbers yet: they come every 6 hours", soft_max = 10
      expr        = "max(last_over_time(provider_cost{provider=\"google\", kind=\"billed\"}[7h]))"
    }
    modal_cost = {
      title       = "Modal: used since the 1st"
      description = "Before the free credits: Modal only bills what is above $30 a month."
      datasource  = "prometheus", unit = "currencyUSD", draw = "lines", interval = "1h", empty = "No numbers yet: they come every 6 hours", soft_max = 1
      expr        = "max(last_over_time(provider_cost{provider=\"modal\", kind=\"before credits\"}[7h]))"
    }
    neon_used = {
      title       = "Neon: the fullest project"
      description = "For each limit, the project that is the closest to it. An email is sent above 75%, the dashed line. At 100%, Neon stops the database until next month."
      datasource  = "prometheus", unit = "percentunit", draw = "lines", interval = "1h", empty = "No numbers yet: they come every 6 hours", limit = 0.75, soft_max = 1, legend = "resource"
      expr        = "max by (resource) (last_over_time(provider_free_used{provider=\"neon\"}[7h]))"
      overrides = [for resource, look in { compute = ["Compute", "#338ced"], storage = ["Storage", "#e76624"], transfer = ["Traffic", "#00a888"] } : {
        matcher    = { id = "byRegexp", options = "/^${resource}$/" }
        properties = [{ id = "displayName", value = look[0] }, { id = "color", value = { mode = "fixed", fixedColor = look[1] } }]
      }]
    }
    modal_apps = {
      title       = "Modal: used per day, by app"
      description = "Before the free credits. Kuma's sandboxes are counted with its server."
      datasource  = "prometheus", unit = "currencyUSD", draw = "bars", legend = "name", interval = "1d", days = 30, empty = "No numbers yet: they come every 6 hours", soft_max = 0.1
      # The total since the 1st goes up, and back to 0: `increase` expects both.
      # Prometheus answers at midnight: the offset puts a day at its own date.
      expr      = "sum by (name) (increase(provider_app_cost{provider=\"modal\"}[1d] offset -1d))"
      color     = { mode = "palette-classic-by-name" }
      overrides = local.modal_overrides
    }
    gemini_requests = {
      title       = "Gemini: requests per day"
      description = "By model. The agent asks several times for one question. Each bar counts the 24 hours before it."
      datasource  = "google", project = var.gemini_project_id, unit = "short", draw = "bars", legend = "model", interval = "1d", days = 30
      expr        = "sum by (model) (increase(${local.gemini}_requests_usage{${local.gemini_day}}[1d]))"
      color       = { mode = "palette-classic-by-name" }
      overrides   = []
    }
    gemini_tokens = {
      title       = "Gemini: tokens read per day"
      description = "By model: what it is sent. Google doesn't count what it writes. Each bar counts the 24 hours before it."
      datasource  = "google", project = var.gemini_project_id, unit = "short", draw = "bars", legend = "model", interval = "1d", days = 30
      expr        = "sum by (model) (increase(${local.gemini}_input_token_count_usage{${local.gemini_day}}[1d]))"
      color       = { mode = "palette-classic-by-name" }
      overrides   = []
    }
    awake = {
      title       = "Google: free hours used, last 30 days"
      description = "Google counts the time an app takes to start and to answer, not the time it is only there. 50 hours a month are free, for all the apps together: the dashed line. Each point counts the 30 days before it."
      datasource  = "google", unit = "suffix:h", draw = "lines", legend = "service_name", interval = "1h", limit = 50, soft_max = 55
      expr        = "sum by (service_name) (increase(${local.awake}[30d])) / 3600 or label_replace(sum(increase(${local.awake}[30d])) / 3600, \"service_name\", \"all\", \"\", \"\")"
      overrides = concat(local.service_overrides, [{
        matcher    = { id = "byRegexp", options = "/^all$/" }
        properties = [{ id = "displayName", value = "All together" }, { id = "color", value = { mode = "fixed", fixedColor = "text" } }, { id = "custom.lineWidth", value = 3 }]
      }])
    }
  }

  # Modal's name of an app => ours. Another one shows under Modal's name.
  modal_overrides = [for app, look in {
    kuma                = [local.services["kuma-gateway"].name, local.services["kuma-gateway"].color]
    "hawkeye-agent"     = [local.services["hawkeye-server"].name, local.services["hawkeye-server"].color]
    "modal-image-build" = ["Image builds", local.status.none]
    } : {
    matcher    = { id = "byRegexp", options = "/^${app}$/" }
    properties = [{ id = "displayName", value = look[0] }, { id = "color", value = { mode = "fixed", fixedColor = look[1] } }]
  }]

  # Green under half of a limit, yellow above, red from where the email is sent.
  used_thresholds = { mode = "absolute", steps = [{ color = local.status.good, value = null }, { color = local.status.warning, value = 0.5 }, { color = local.status.bad, value = 0.75 }] }

  neon_limits = { compute = "Compute, of 100 h", storage = "Storage, of 1 GB", transfer = "Traffic, of 5 GB" }

  billing_dashboard = {
    uid           = "monsieurtis-billing"
    title         = "Billing"
    description   = "Is anything paid, and how close the free plans are to their limit."
    tags          = ["monsieurtis"]
    timezone      = "browser"
    time          = { from = "now-30d", to = "now" }
    schemaVersion = 39
    links         = [{ type = "link", title = "Uptime and performance", icon = "external link", url = "/d/monsieurtis-overview", targetBlank = false }]
    panels = concat(
      [
        {
          id          = 1
          type        = "stat"
          title       = "To pay this month"
          description = "What Google and Modal bill, once the free part is taken off. Neon's free plan never bills: it stops the database instead."
          datasource  = local.datasources.prometheus
          gridPos     = { x = 0, y = 0, w = 10, h = 6 }
          fieldConfig = {
            defaults = {
              displayName = "$${__field.labels.provider}", decimals = 2, noValue = "No number yet"
              color       = { mode = "thresholds" }
              thresholds  = { mode = "absolute", steps = [{ color = local.status.good, value = null }, { color = local.status.bad, value = 1 }] }
            }
            overrides = [for provider, look in { google = ["Google", "currencyEUR"], modal = ["Modal", "currencyUSD"] } : {
              matcher = { id = "byRegexp", options = "/^${provider}$/" }, properties = [{ id = "displayName", value = look[0] }, { id = "unit", value = look[1] }]
            }]
          }
          options = merge(local.tile, { text = { titleSize = 16, valueSize = 52 } })
          targets = [{ refId = "A", expr = "max by (provider) (last_over_time(provider_cost{kind=\"billed\"}[13h]))", instant = true, range = false }]
        },
        {
          id          = 2
          type        = "bargauge"
          title       = "Free part and budget used"
          description = "Sign-in: hours awake in the last 30 days, of the 50 that Google gives each month. Modal: of its $30 of credits. Google: billed, of the budget."
          datasource  = { type = "datasource", uid = "-- Mixed --" }
          gridPos     = { x = 10, y = 0, w = 10, h = 6 }
          fieldConfig = {
            defaults = {
              unit       = "percentunit", decimals = 1, min = 0, max = 1
              color      = { mode = "thresholds" }
              thresholds = local.used_thresholds
            }
            overrides = [for ref, name in { A = "Sign-in hours", B = "Modal credits", C = "Google's budget" } : {
              matcher = { id = "byFrameRefID", options = ref }, properties = [{ id = "displayName", value = name }]
            }]
          }
          # Grafana makes room for the name with the most letters: it must also be the widest.
          options          = { reduceOptions = { calcs = ["lastNotNull"] }, orientation = "horizontal", displayMode = "basic", valueMode = "text", namePlacement = "left", showUnfilled = true, sizing = "manual", minVizHeight = 16, maxVizHeight = 28 }
          timeFrom         = "1h"
          hideTimeOverride = true
          interval         = "10m"
          targets = [
            {
              refId       = "A", datasource = local.datasources.google, queryType = "promQL", timeSeriesList = {}
              promQLQuery = { projectName = var.project_id, step = "$__interval", expr = "sum(increase(run_googleapis_com:container_billable_instance_time{${local.run_service}, service_name=\"identity\"}[30d])) / 180000" }
            },
            { refId = "B", datasource = local.datasources.prometheus, expr = "max(last_over_time(provider_free_used{provider=\"modal\"}[13h]))", instant = true, range = false },
            { refId = "C", datasource = local.datasources.prometheus, expr = "max(last_over_time(provider_cost{provider=\"google\", kind=\"billed\"}[13h])) / max(last_over_time(provider_cost{provider=\"google\", kind=\"budget\"}[13h]))", instant = true, range = false },
          ]
        },
        {
          id          = 3
          type        = "stat"
          title       = "Numbers read"
          description = "The providers are asked every 6 hours. An email is sent after 13 hours without numbers."
          datasource  = local.datasources.prometheus
          gridPos     = { x = 20, y = 0, w = 4, h = 6 }
          fieldConfig = {
            defaults = {
              unit  = "dateTimeFromNow", noValue = "Not for 13 hours"
              color = { mode = "fixed", fixedColor = "text" }
            }
            overrides = []
          }
          options = merge(local.tile, { textMode = "value", text = { valueSize = 22 } })
          targets = [{ refId = "A", expr = "max(max_over_time(timestamp(provider_cost)[13h:1m])) * 1000", instant = true, range = false }]
        },
        {
          id          = 4
          type        = "table"
          title       = "Neon: how full each database is, this month"
          description = "Green under half, yellow above, red from 75%, when an email is sent. At 100%, Neon stops the database until next month."
          datasource  = local.datasources.prometheus
          gridPos     = { x = 0, y = 6, w = 24, h = 6 }
          fieldConfig = {
            defaults = {
              unit       = "percentunit", decimals = 1, min = 0, max = 1
              color      = { mode = "thresholds" }
              thresholds = local.used_thresholds
              custom     = { cellOptions = { type = "gauge", mode = "basic", valueDisplayMode = "text" } }
            }
            overrides = [{
              matcher = { id = "byName", options = "Database" }
              properties = [
                { id = "custom.cellOptions", value = { type = "auto" } },
                { id = "custom.width", value = 160 },
                { id = "mappings", value = [{ type = "value", options = { identity = { text = "Sign-in" }, kuma = { text = "Kuma" }, linlin = { text = "Linlin" }, hawkeye = { text = "Hawkeye" } } }] },
              ]
            }]
          }
          options = { showHeader = true, cellHeight = "md", footer = { show = false } }
          targets = [for i, resource in keys(local.neon_limits) : {
            refId = resource, format = "table", instant = true, range = false
            expr  = "max by (name) (last_over_time(provider_free_used{provider=\"neon\", resource=\"${resource}\"}[13h]))"
          }]
          transformations = [
            { id = "joinByField", options = { byField = "name", mode = "outer" } },
            { id = "organize", options = {
              excludeByName = { "Time" = true, "Time 1" = true, "Time 2" = true, "Time 3" = true }
              renameByName  = merge({ name = "Database" }, { for resource, title in local.neon_limits : "Value #${resource}" => title })
            } },
          ]
        },
        {
          id          = 5
          type        = "bargauge"
          title       = "Gemini: free requests used"
          description = "Of what each model may be asked in a day, in the last 24 hours. An email is sent above 75%. At 100%, Hawkeye's agent stops answering until the next day."
          datasource  = local.datasources.google
          gridPos     = { x = 0, y = 12, w = 10, h = 6 }
          fieldConfig = {
            defaults = {
              displayName = "$${__field.labels.model}", noValue = "None for 24 hours"
              unit        = "percentunit", decimals = 1, min = 0, max = 1
              color       = { mode = "thresholds" }
              thresholds  = local.used_thresholds
            }
            overrides = []
          }
          options          = { reduceOptions = { calcs = ["lastNotNull"] }, orientation = "horizontal", displayMode = "basic", valueMode = "text", namePlacement = "top", showUnfilled = true, sizing = "manual", minVizHeight = 16, maxVizHeight = 28 }
          timeFrom         = "1h"
          hideTimeOverride = true
          interval         = "10m"
          targets = [{
            refId       = "A", queryType = "promQL", timeSeriesList = {}
            promQLQuery = { projectName = var.gemini_project_id, step = "$__interval", expr = local.gemini_used }
          }]
        },
        {
          id          = 6
          type        = "bargauge"
          title       = "Modal: used since the 1st, by app"
          description = "Before the free credits: Modal only bills what is above $30 a month, for all of them together. Kuma's sandboxes are counted with its server."
          datasource  = local.datasources.prometheus
          gridPos     = { x = 10, y = 12, w = 9, h = 6 }
          fieldConfig = {
            defaults = {
              displayName = "$${__field.labels.name}", noValue = "No number yet"
              unit        = "currencyUSD", decimals = 2, min = 0
              color       = { mode = "palette-classic-by-name" }
            }
            overrides = local.modal_overrides
          }
          options = { reduceOptions = { calcs = ["lastNotNull"] }, orientation = "horizontal", displayMode = "basic", valueMode = "text", namePlacement = "left", showUnfilled = true, sizing = "manual", minVizHeight = 16, maxVizHeight = 28 }
          targets = [{ refId = "A", expr = "sort_desc(max by (name) (last_over_time(provider_app_cost{provider=\"modal\"}[13h])))", instant = true, range = false }]
        },
        {
          id          = 7
          type        = "stat"
          title       = "Modal: inference since the 1st"
          description = "The models that Modal serves, billed by the token. Before the free credits. Modal gives the cost, not the number of tokens."
          datasource  = local.datasources.prometheus
          gridPos     = { x = 19, y = 12, w = 5, h = 6 }
          fieldConfig = {
            defaults = {
              unit  = "currencyUSD", decimals = 2, noValue = "No number yet"
              color = { mode = "fixed", fixedColor = "text" }
            }
            overrides = []
          }
          options = merge(local.tile, { textMode = "value" })
          targets = [{ refId = "A", expr = "max(last_over_time(provider_cost{provider=\"modal\", kind=\"inference\"}[13h]))", instant = true, range = false }]
        },
        { id = 100, type = "row", title = "Over time", collapsed = false, panels = [], gridPos = { x = 0, y = 18, w = 24, h = 1 } },
      ],
      [for i, key in ["google_cost", "modal_cost", "neon_used", "modal_apps", "gemini_requests", "gemini_tokens", "awake"] : merge(local.chart_panels[key], {
        id = 10 + i, gridPos = { x = i % 2 * 12, y = 19 + floor(i / 2) * 8, w = key == "awake" ? 24 : 12, h = 8 }
      })],
    )
  }
}

resource "grafana_dashboard" "billing" {
  provider    = grafana.stack
  folder      = grafana_folder.monsieurtis.uid
  config_json = jsonencode(local.billing_dashboard)
}
