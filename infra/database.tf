# All that is saved: server/migrations/ says how it looks. What people write in it is locked.
resource "cloudflare_d1_database" "uhoh" {
  account_id = var.account
  name       = "uhoh"

  # Only in the EU, as the GDPR agreement says. It can't be changed later: OpenTofu would delete the database and make a
  # new one, and the protection below stops that.
  jurisdiction = "eu"

  lifecycle {
    prevent_destroy = !var.down
  }
}

# This goes in wrangler.jsonc, as "database_id".
output "database" {
  value = cloudflare_d1_database.uhoh.id
}
