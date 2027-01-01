# Without the domain there is no site and no email, so "tofu destroy" refuses to take it away, unless `down` is true.
resource "cloudflare_zone" "site" {
  account = { id = var.account }
  name    = var.domain
  type    = "full"

  lifecycle {
    prevent_destroy = !var.down
  }
}

# Where the domain is bought, it has to lead to these. It works when the status is "active".
output "domain" {
  value = {
    status      = cloudflare_zone.site.status
    nameservers = cloudflare_zone.site.name_servers
  }
}

resource "cloudflare_zone_setting" "site" {
  for_each = {
    ssl             = "strict"
    min_tls_version = "1.3"

    # The server refuses /api on http://, so that nobody misses that an address is wrong. The redirect below takes the
    # rest.
    always_use_https = "off"

    # It would change the email addresses in our pages, and put a script there.
    email_obfuscation = "off"

    # It stops what doesn't look like a person's browser, and that is how reports look when they come from bunny.net.
    browser_check = "off"

    # Phones would tell Cloudflare when something fails, straight past bunny.net. Then it sees their internet address.
    # The two empty ones are how Cloudflare answers.
    nel = { enabled = false, success_fraction = null, failure_fraction = null }

    # Statistics about who visits.
    rum = "off"
  }

  zone_id    = cloudflare_zone.site.id
  setting_id = each.key
  value      = each.value
}

# It stops the same as browser_check above.
resource "cloudflare_bot_management" "site" {
  zone_id    = cloudflare_zone.site.id
  fight_mode = false
  enable_js  = false
}

resource "cloudflare_ruleset" "redirect" {
  zone_id = cloudflare_zone.site.id
  name    = "default"
  kind    = "zone"
  phase   = "http_request_dynamic_redirect"

  rules = [{
    description = "www and http to the one address"
    expression  = "(http.host eq \"www.${var.domain}\") or (not ssl and not starts_with(http.request.uri.path, \"/api/\"))"
    action      = "redirect"
    action_parameters = {
      from_value = {
        status_code           = 301
        preserve_query_string = true
        target_url            = { expression = "concat(\"https://${var.domain}\", http.request.uri.path)" }
      }
    }
  }]
}

# It leads nowhere by itself. The redirect takes over before that.
resource "cloudflare_dns_record" "www" {
  zone_id = cloudflare_zone.site.id
  type    = "AAAA"
  name    = "www.${var.domain}"
  content = "100::"
  proxied = true
  ttl     = 1
  comment = "Redirected to ${var.domain} by a rule"
}

# Only the ones that Cloudflare uses may make certificates for us.
resource "cloudflare_dns_record" "certificates" {
  for_each = {
    for pair in setproduct(["issue", "issuewild"], ["letsencrypt.org", "pki.goog", "sectigo.com", "ssl.com"]) :
    join(" ", pair) => { tag = pair[0], value = pair[1] }
  }

  zone_id = cloudflare_zone.site.id
  type    = "CAA"
  name    = var.domain
  ttl     = 1
  data    = { flags = 0, tag = each.value.tag, value = each.value.value }
}

# Where they write if someone else asks for one.
resource "cloudflare_dns_record" "certificates_contact" {
  zone_id = cloudflare_zone.site.id
  type    = "CAA"
  name    = var.domain
  ttl     = 1
  data    = { flags = 0, tag = "iodef", value = "mailto:support@${var.domain}" }
}
