variable "region" {
  description = "AWS region for the server."
  type        = string
  default     = "eu-north-1"
}

variable "profile" {
  description = "AWS CLI profile (from ~/.aws/config) that Terraform signs in with."
  type        = string
}

variable "my_ip" {
  description = "My public IPv4 address. Only this address can reach SSH (22) and staging (8080)."
  type        = string

  validation {
    condition     = can(regex("^[0-9]{1,3}(\\.[0-9]{1,3}){3}$", var.my_ip)) && can(cidrhost("${var.my_ip}/32", 0))
    error_message = "my_ip must be a single IPv4 address without a prefix, e.g. 203.0.113.10."
  }
}

variable "public_key_path" {
  description = "My SSH public key, for the default ubuntu user."
  type        = string
  default     = "~/.ssh/id_ed25519.pub"

  validation {
    condition     = can(regex("^(ssh-|ecdsa-)", file(pathexpand(var.public_key_path))))
    error_message = "public_key_path must point to a public key (.pub), never a private key."
  }
}

variable "deploy_public_key_path" {
  description = "Public half of the CI deploy key (its private half is the DEPLOY_SSH_KEY secret). Used only by the deploy user."
  type        = string

  # A private key here would end up in user_data and the Terraform state.
  validation {
    condition     = can(regex("^(ssh-|ecdsa-)", file(pathexpand(var.deploy_public_key_path))))
    error_message = "deploy_public_key_path must point to a public key (.pub), never a private key."
  }
}

variable "instance_type" {
  description = "EC2 instance type. t3.small has 2 GiB RAM for two Next.js containers and Caddy."
  type        = string
  default     = "t3.small"
}
