output "public_ip" {
  description = "Elastic IP. Production: http://<ip>, staging: http://<ip>:8080 (my IP only)."
  value       = aws_eip.server.public_ip
}

output "public_dns" {
  description = "Public DNS name of the Elastic IP."
  value       = aws_eip.server.public_dns
}

output "deploy_role_arn" {
  description = "GitHub Actions variable AWS_DEPLOY_ROLE_ARN."
  value       = aws_iam_role.github_deploy.arn
}

output "security_group_id" {
  description = "GitHub Actions variable DEPLOY_SECURITY_GROUP_ID."
  value       = aws_security_group.server.id
}

output "ssh_command" {
  description = "SSH in as the admin user."
  value       = "ssh ubuntu@${aws_eip.server.public_ip}"
}
