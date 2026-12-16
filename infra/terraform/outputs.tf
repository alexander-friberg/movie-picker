output "public_ip" {
  description = "Elastic IP. Production: http://<ip>, staging: http://<ip>:8080 (my IP only)."
  value       = aws_eip.server.public_ip
}

output "public_dns" {
  description = "Public DNS name of the Elastic IP."
  value       = aws_eip.server.public_dns
}

output "ssh_command" {
  description = "SSH in as the admin user."
  value       = "ssh ubuntu@${aws_eip.server.public_ip}"
}
