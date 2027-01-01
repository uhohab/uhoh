# bunny.net stands between the phones and Cloudflare, so that nobody has both the report and the phone's internet
# address: see "Anonymity" in the README. The key comes from BUNNYNET_API_KEY.
provider "bunnynet" {}

locals {
  stickers = "go.${var.domain}" # the same as stickerSite in lib/company.ts
}

resource "bunnynet_pullzone" "stickers" {
  name = replace(var.domain, ".", "-")

  # Never on, not even with the addresses hidden: they are only hidden when someone reads the log. The add-on turns it
  # on if this isn't here.
  log_enabled         = false
  log_forward_enabled = false
  log_storage_enabled = false

  origin {
    type                = "OriginUrl"
    url                 = "https://${var.domain}"
    forward_host_header = false # Cloudflare only knows the site by its own name
    verify_ssl          = true
  }

  # Only through places in the EU, so that is where the address stays.
  routing {
    tier    = "Standard"
    zones   = ["EU"]
    filters = ["eu"]
  }

  # Keeps pictures, fonts and code for as long as our server says. Never pages, as the same address has one for each
  # language, and never what the server answers.
  cache_enabled         = true
  cache_expiration_time = -1

  tls_level          = "ModernOnly"
  tls_support        = [] # neither 1.0 nor 1.1
  cors_enabled       = false
  websockets_enabled = false
}

# Their firewall, Bunny Shield, isn't here, and must never be: it has a log of its own, with addresses.

# bunny.net tells the server about each phone, unless this takes it out. It doesn't let us take out its own headers,
# which begin with CDN-. They have the country, the region, if it is a phone and how its browser connects. Nobody saves
# them: see "What can still give someone away" in the README.
resource "bunnynet_pullzone_edgerule" "hide_the_phone" {
  pullzone    = bunnynet_pullzone.stickers.id
  enabled     = true
  priority    = 1
  description = "Take out the address and the browser"

  # Null leaves the header out. The add-on takes that for the same as "", but stops at "".
  actions = [
    for header, value in {
      "User-Agent"         = "Uhoh"
      "X-Real-IP"          = null
      "X-Forwarded-For"    = null
      "Referer"            = null
      "Sec-CH-UA"          = null
      "Sec-CH-UA-Mobile"   = null
      "Sec-CH-UA-Platform" = null
    } : { type = "SetRequestHeader", parameter1 = header, parameter2 = value, parameter3 = null }
  ]

  match_type = "MatchAny"
  triggers = [{
    type       = "Url"
    match_type = "MatchAny"
    patterns   = ["*"]
    parameter1 = null
    parameter2 = null
  }]
}

# Where the stickers lead. Never proxied: then the phones would go through Cloudflare first, and end up in its log.
resource "cloudflare_dns_record" "stickers" {
  zone_id = cloudflare_zone.site.id
  type    = "CNAME"
  name    = local.stickers
  content = "${bunnynet_pullzone.stickers.name}.${bunnynet_pullzone.stickers.cdn_domain}"
  proxied = false
  ttl     = 1
}

# Last of all, so that no phone gets through before the rule is there. The certificate needs the record.
resource "bunnynet_pullzone_hostname" "stickers" {
  pullzone    = bunnynet_pullzone.stickers.id
  name        = local.stickers
  tls_enabled = true
  force_ssl   = true
  depends_on  = [bunnynet_pullzone_edgerule.hide_the_phone, cloudflare_dns_record.stickers]
}
