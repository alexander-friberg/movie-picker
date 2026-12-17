# One EC2 instance in the default VPC, running production (:80) and staging
# (:8080) behind Caddy. See docs/research.md and ADR 0004.

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

resource "aws_key_pair" "admin" {
  key_name   = "movie-picker-admin"
  public_key = file(pathexpand(var.public_key_path))
}

resource "aws_security_group" "server" {
  name        = "movie-picker"
  description = "Movie Picker: HTTP for everyone; SSH and staging only for me"
}

resource "aws_vpc_security_group_ingress_rule" "http" {
  security_group_id = aws_security_group.server.id
  description       = "Production"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
  cidr_ipv4         = "0.0.0.0/0"
}

# HTTPS for the production domain (Caddy, deploy/Caddyfile). TCP only.
resource "aws_vpc_security_group_ingress_rule" "https" {
  security_group_id = aws_security_group.server.id
  description       = "Production HTTPS"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  cidr_ipv4         = "0.0.0.0/0"
}

# Staging is admin-only: the IP allowlist is its only protection.
resource "aws_vpc_security_group_ingress_rule" "staging" {
  security_group_id = aws_security_group.server.id
  description       = "Staging, my IP only"
  ip_protocol       = "tcp"
  from_port         = 8080
  to_port           = 8080
  cidr_ipv4         = "${var.my_ip}/32"
}

resource "aws_vpc_security_group_ingress_rule" "ssh" {
  security_group_id = aws_security_group.server.id
  description       = "SSH, my IP only"
  ip_protocol       = "tcp"
  from_port         = 22
  to_port           = 22
  cidr_ipv4         = "${var.my_ip}/32"
}

resource "aws_vpc_security_group_egress_rule" "all" {
  security_group_id = aws_security_group.server.id
  description       = "Image pulls, TMDB, Groq, package updates"
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_instance" "server" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  key_name               = aws_key_pair.admin.key_name
  vpc_security_group_ids = [aws_security_group.server.id]

  user_data = templatefile("${path.module}/../cloud-init/user-data.yaml", {
    deploy_public_key = trimspace(file(pathexpand(var.deploy_public_key_path)))
  })

  root_block_device {
    volume_type = "gp3"
    volume_size = 20
    encrypted   = true
  }

  # T3 defaults to "unlimited", which bills sustained CPU above the instance
  # price. "standard" throttles instead.
  credit_specification {
    cpu_credits = "standard"
  }

  # IMDSv2 only.
  metadata_options {
    http_tokens = "required"
  }

  tags = {
    Name = "movie-picker"
  }

  lifecycle {
    # A newer Ubuntu image must not replace the running server.
    # cloud-init only runs on first boot, so user_data edits change nothing
    # on a running server either.
    ignore_changes = [ami, user_data]
  }
}

resource "aws_eip" "server" {
  instance = aws_instance.server.id
  domain   = "vpc"

  tags = {
    Name = "movie-picker"
  }
}
