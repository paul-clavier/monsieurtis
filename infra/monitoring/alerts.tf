resource "grafana_folder" "monsieurtis" {
  provider = grafana.stack
  title    = "MonsieurTis"
}

resource "grafana_contact_point" "email" {
  provider = grafana.stack
  name     = "monsieurtis-email"

  email {
    addresses = [var.alert_email]
  }
}

locals {
  run_service = "monitored_resource=\"cloud_run_revision\""

  # Gemini's free tier: what each model was asked in the last 24 hours, of what it
  # may be in a day. Google starts again at midnight in California.
  gemini      = "generativelanguage_googleapis_com:quota_generate_content_free_tier"
  gemini_day  = "limit_name=~\".*PerDay.*\""
  gemini_used = "sum by (model) (increase(${local.gemini}_requests_usage{${local.gemini_day}}[1d])) / max by (model) (max_over_time(${local.gemini}_requests_limit{${local.gemini_day}}[1d]))"

  # Each query only returns what is wrong, with a value above 0: nothing
  # returned is good news. `every` is how often it runs, in seconds: a million series read from Google a month are
  # free, so its rules run every 15 minutes, and look back further: Google
  # shows a point a few minutes late.
  alerts = {
    sites = {
      every = 60
      rules = {
        "Site down" = {
          datasource = "prometheus"
          expr       = "max by (job, instance) (max_over_time(probe_success[11m])) == bool 0"
          summary    = "{{ $labels.instance }} did not open, twice in a row."
        }
      }
    }
    # The numbers come every 6 hours: usage.tf.
    usage = {
      every = 3600
      rules = {
        "Free plan almost used" = {
          datasource = "prometheus"
          expr       = "last_over_time(provider_free_used[13h]) > 0.75"
          summary    = "{{ $labels.provider }}, {{ $labels.name }}: more than 75% of this month's free {{ $labels.resource }} is used. Past 100%, Neon stops the database until next month, and Modal bills."
        }
        "Something is billed" = {
          datasource = "prometheus"
          expr       = "last_over_time(provider_cost{kind=\"billed\"}[13h]) > 1"
          summary    = "{{ $labels.provider }} bills more than 1 {{ $labels.currency }} this month. All of this should be free."
        }
        "Usage can't be read" = {
          datasource = "prometheus"
          expr       = "absent_over_time({__name__=~\"provider_cost|provider_free_used\"}[13h])"
          summary    = "No usage of the providers for 13 hours. Look at the job `usage`."
        }
      }
    }
    google = {
      every = 900
      rules = {
        # With a key that doesn't work, the data source answers "no data" and not
        # an error, so all the rules below would look fine. This one always has
        # data, from the backups: to have none is the alert.
        "Google can't be read" = {
          datasource = "stackdriver"
          expr       = "sum(increase(run_googleapis_com:job_completed_execution_count[14d])) == bool 0"
          summary    = "Grafana gets no metrics from Google: the other alerts are blind. Check the data source and its key."
          no_data    = "Alerting"
        }
        "Service errors" = {
          datasource = "stackdriver"
          expr       = "sum by (service_name) (increase(run_googleapis_com:request_count{${local.run_service}, response_code_class=\"5xx\"}[25m])) > 2"
          summary    = "{{ $labels.service_name }} answered with server errors, 3 or more in 25 minutes."
        }
        "Job failed" = {
          datasource = "stackdriver"
          expr       = "sum by (job_name) (increase(run_googleapis_com:job_completed_execution_count{result=\"failed\"}[25m])) > 0"
          summary    = "The job {{ $labels.job_name }} failed (a backup, an import, or the migration of a deploy)."
        }
        # Also when the job never started, which is not a failure to Google.
        # An app is in it from its first backup on.
        "Backup missing" = {
          datasource = "stackdriver"
          expr       = "(sum by (job_name) (increase(run_googleapis_com:job_completed_execution_count{result=\"succeeded\", job_name=~\".+-backup\", job_name!=\"hawkeye-backup\"}[14d])) > 0) unless (sum by (job_name) (increase(run_googleapis_com:job_completed_execution_count{result=\"succeeded\", job_name=~\".+-backup\"}[26h])) > 0)"
          summary    = "No {{ $labels.job_name }} succeeded for 26 hours. Backups are deleted after 7 days."
        }
        # Once a week: see `var.apps` in infra/cloud.
        "Weekly backup missing" = {
          datasource = "stackdriver"
          expr       = "(sum by (job_name) (increase(run_googleapis_com:job_completed_execution_count{result=\"succeeded\", job_name=\"hawkeye-backup\"}[21d])) > 0) unless (sum by (job_name) (increase(run_googleapis_com:job_completed_execution_count{result=\"succeeded\", job_name=\"hawkeye-backup\"}[8d])) > 0)"
          summary    = "No {{ $labels.job_name }} succeeded for 8 days. Its backups are deleted after 28 days."
        }
        "Service memory" = {
          datasource = "stackdriver"
          expr       = "histogram_quantile(0.99, sum by (service_name, container_name, le) (increase(run_googleapis_com:container_memory_utilizations_bucket{${local.run_service}}[25m]))) > 0.9"
          summary    = "{{ $labels.service_name }} uses more than 90% of its memory: it is stopped at 100%."
        }
        # Paid by the second it starts or answers: 180,000 a month are free, with
        # its one CPU. The other services are far from it.
        "Free tier: sign-in" = {
          datasource = "stackdriver"
          expr       = "sum by (service_name) (increase(run_googleapis_com:container_billable_instance_time{${local.run_service}, service_name=\"identity\"}[30d])) > 135000"
          summary    = "The sign-in was up for more than 37 hours in 30 days. After 50 in a month, Google charges for it. Is something calling it all the time?"
        }
        "Free tier: Gemini" = {
          datasource = "stackdriver"
          project    = var.gemini_project_id
          expr       = "${local.gemini_used} > 0.75"
          summary    = "{{ $labels.model }} got more than 75% of its free requests of a day. At 100%, Hawkeye's agent stops answering until the next day."
        }
      }
    }
  }

  # How each kind of data source takes a PromQL query.
  datasource_uids = {
    prometheus  = local.uptime_datasource_uid
    stackdriver = grafana_data_source.metrics.uid
  }
}

resource "grafana_rule_group" "this" {
  provider = grafana.stack
  for_each = local.alerts

  name             = each.key
  folder_uid       = grafana_folder.monsieurtis.uid
  interval_seconds = each.value.every

  dynamic "rule" {
    for_each = each.value.rules

    content {
      name           = rule.key
      for            = "0s"
      condition      = "threshold"
      no_data_state  = try(rule.value.no_data, "OK")
      exec_err_state = "Error"
      annotations    = { summary = rule.value.summary }

      data {
        ref_id         = "query"
        datasource_uid = local.datasource_uids[rule.value.datasource]
        relative_time_range {
          from = 600
          to   = 0
        }
        model = rule.value.datasource == "prometheus" ? jsonencode({
          refId   = "query"
          expr    = rule.value.expr
          instant = true
          range   = false
          }) : jsonencode({
          refId     = "query"
          queryType = "promQL"
          # Without it, the data source takes the query for an old one, and crashes.
          timeSeriesList = {}
          promQLQuery    = { projectName = try(rule.value.project, var.project_id), expr = rule.value.expr, step = "300s" }
        })
      }

      # Google only answers with a range: its last value.
      data {
        ref_id         = "last"
        datasource_uid = "__expr__"
        relative_time_range {
          from = 0
          to   = 0
        }
        model = jsonencode({ refId = "last", type = "reduce", reducer = "last", expression = "query" })
      }

      data {
        ref_id         = "threshold"
        datasource_uid = "__expr__"
        relative_time_range {
          from = 0
          to   = 0
        }
        model = jsonencode({
          refId      = "threshold"
          type       = "threshold"
          expression = "last"
          conditions = [{ evaluator = { type = "gt", params = [0] } }]
        })
      }

      # Set per rule, so the stack's root notification policy is left alone.
      notification_settings {
        contact_point   = grafana_contact_point.email.name
        group_by        = ["alertname", "grafana_folder"]
        repeat_interval = "12h"
      }
    }
  }
}
