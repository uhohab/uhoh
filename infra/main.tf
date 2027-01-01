# What is around the server: the domain, the email, the database and the alerts at Cloudflare, and bunny.net in front of
# it. OpenTofu makes it so, and says if anyone has changed it: see "Infrastructure as code" in the README. The server
# itself is published by wrangler.
terraform {
  required_version = "~> 1.12"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "5.30.0"
    }
    bunnynet = {
      source  = "BunnyWay/bunnynet"
      version = "0.21.1"
    }
  }

  # A list of what is built. It has our own email addresses in it, so Git ignores it.
  backend "local" {}
}

# The key comes from CLOUDFLARE_API_TOKEN, and is never written in a file.
provider "cloudflare" {}

variable "account" {
  description = "The ID of the account at Cloudflare"
  type        = string
}

variable "domain" {
  description = "The address of the site"
  type        = string
  default     = "uhoh.app"
}

variable "mailbox" {
  description = "Our own email addresses, which get what is sent to the domain"
  type        = set(string)
}

variable "down" {
  description = "Lets \"tofu destroy\" take the domain and the database too, with all that is saved. Never put it in a file"
  type        = bool
  default     = false
}
