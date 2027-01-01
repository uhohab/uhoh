# Email to us. The Worker uhoh-mailbox sends it on, as a rule can only lead to one address.
resource "cloudflare_email_routing_dns" "site" {
  zone_id = cloudflare_zone.site.id
}

# Cloudflare sends each one a link to press before it gets any email.
resource "cloudflare_email_routing_address" "ours" {
  for_each   = var.mailbox
  account_id = var.account
  email      = each.key
}

resource "cloudflare_email_routing_rule" "to_us" {
  for_each = toset(["hello", "support", "privacy", "noreply"])
  zone_id  = cloudflare_zone.site.id
  name     = each.key
  enabled  = true
  priority = 0
  matchers = [{ type = "literal", field = "to", value = "${each.key}@${var.domain}" }]
  actions  = [{ type = "worker", value = ["uhoh-mailbox"] }]
}

# The server's emails to the managers. Cloudflare makes the records that show that they are ours, at cf-bounce.
resource "cloudflare_email_sending_subdomain" "site" {
  zone_id = cloudflare_zone.site.id
  name    = var.domain

  # Never on, or Cloudflare keeps what the emails say for a week. Then whoever gets into the account could read new codes.
  # It is on from the start if this isn't here.
  preview_enabled = false

  # Cloudflare stops writing to an address that doesn't work, or where someone has said that we are spam. This makes it
  # say so, and then it ends up in the log.
  drop_suppressed_recipients = false

  # Otherwise Cloudflare makes a record of its own for that too, and with two of them neither counts.
  depends_on = [cloudflare_dns_record.dmarc]
}

# Email that only pretends to be from us ends up as spam.
resource "cloudflare_dns_record" "dmarc" {
  zone_id = cloudflare_zone.site.id
  type    = "TXT"
  name    = "_dmarc.${var.domain}"
  content = "\"v=DMARC1; p=quarantine\""
  ttl     = 1
}
