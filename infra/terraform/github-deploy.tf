# Lets the deploy workflow (T11b) open SSH for its own runner during a deploy.
# GitHub's runners have changing IPs, and port 22 is otherwise only open to
# my_ip. The workflow signs in with GitHub OIDC (no AWS keys stored in GitHub),
# adds a rule for its own IP, deploys over SSH and removes the rule again.

variable "github_repo" {
  description = "GitHub repository (owner/name) whose develop and main branches may deploy."
  type        = string
  default     = "alexander-friberg/movie-picker"
}

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

data "aws_iam_policy_document" "github_deploy_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    # Only workflow runs on these two branches of this repository.
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values = [
        "repo:${var.github_repo}:ref:refs/heads/develop",
        "repo:${var.github_repo}:ref:refs/heads/main",
      ]
    }
  }
}

resource "aws_iam_role" "github_deploy" {
  name                 = "movie-picker-github-deploy"
  assume_role_policy   = data.aws_iam_policy_document.github_deploy_trust.json
  max_session_duration = 3600
}

# Only adding and removing rules on this one security group. IAM cannot limit
# the port or CIDR of a rule, so the role is limited to the two branches above.
data "aws_iam_policy_document" "github_deploy" {
  statement {
    actions = [
      "ec2:AuthorizeSecurityGroupIngress",
      "ec2:RevokeSecurityGroupIngress",
    ]
    resources = [aws_security_group.server.arn]
  }
}

resource "aws_iam_role_policy" "github_deploy" {
  name   = "open-ssh-for-deploy"
  role   = aws_iam_role.github_deploy.id
  policy = data.aws_iam_policy_document.github_deploy.json
}
