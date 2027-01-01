# When Cloudflare emails us. It has made an alert about what it costs by itself, so that one isn't here.
resource "cloudflare_notification_policy" "alert" {
  for_each = {
    universal_ssl_event_type     = "The certificate"
    dos_attack_l7                = "An attack"
    abuse_report_alert           = "Someone has reported the site"
    block_notification_new_block = "Cloudflare has blocked something of ours"
    security_insights_alert      = "A hole in the settings"
  }

  account_id = var.account
  name       = each.value
  alert_type = each.key
  enabled    = true
  mechanisms = { email = [for address in var.mailbox : { id = address }] }
}

resource "cloudflare_notification_policy" "incident" {
  account_id = var.account
  name       = "Cloudflare has a problem of its own"
  alert_type = "incident_alert"
  enabled    = true
  mechanisms = { email = [for address in var.mailbox : { id = address }] }
  filters    = { incident_impact = ["INCIDENT_IMPACT_MAJOR", "INCIDENT_IMPACT_CRITICAL"] }
}

# These search the server's log every five minutes. The server has no part in it, so they work when it doesn't.
resource "cloudflare_notification_policy" "monitor" {
  for_each = {
    # As long as new errors come, there is another email each hour.
    "An error in the log" = {
      search   = "level = 'error' AND timestamp >= NOW() - INTERVAL '15' MINUTE"
      window   = "15m"
      operator = ">"
      value    = "0"
      again    = "1h"
    }
    # The work of the night failed, or never ran. There is another email each day until it works.
    "A missed night" = {
      search   = "attributes['event'] = 'nightly_done' AND timestamp >= NOW() - INTERVAL '25' HOUR"
      window   = "25h"
      operator = "<"
      value    = "1"
      again    = "24h"
    }
  }

  account_id     = var.account
  name           = each.key
  alert_type     = "custom_analytics"
  alert_interval = each.value.again
  enabled        = true
  mechanisms     = { email = [for address in var.mailbox : { id = address }] }
  # Cloudflare wants the window too, although the search has it. It has to be the same.
  filters = {
    source                                 = ["sql_api"]
    alert_trigger_preferences_short_window = [each.value.window]
    selectors                              = ["SELECT COUNT(*) AS value FROM logs.workersLogs WHERE accountTag = '${var.account}' AND scriptName = 'uhoh' AND ${each.value.search}"]
    execution_interval                     = ["5m"]
    alert_trigger_preferences              = ["threshold"]
    alert_trigger_preferences_operator     = [each.value.operator]
    alert_trigger_preferences_value        = [each.value.value]
  }
}
