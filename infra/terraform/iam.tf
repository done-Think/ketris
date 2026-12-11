# IAM user dedicado (não role — o app não roda dentro da AWS, é serverless na Vercel), com
# policy restrita só ao bucket de uploads. Sem AmazonS3FullAccess, sem delete amplo.
resource "aws_iam_user" "app_storage" {
  name = "${var.project_name}-${var.environment}-app-storage"
}

resource "aws_iam_access_key" "app_storage" {
  user = aws_iam_user.app_storage.name
}

data "aws_iam_policy_document" "app_storage" {
  statement {
    sid       = "ListBucket"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.uploads.arn]
  }

  statement {
    sid       = "ReadWriteObjects"
    actions   = ["s3:PutObject", "s3:GetObject"]
    resources = ["${aws_s3_bucket.uploads.arn}/*"]
  }

  # Face Check must erase previous versions as well as current objects. Deletion
  # remains restricted to this prefix; contract/property uploads are unaffected.
  statement {
    sid       = "ListFaceCheckVersions"
    actions   = ["s3:ListBucketVersions"]
    resources = [aws_s3_bucket.uploads.arn]
    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values   = ["face_check/*"]
    }
  }

  statement {
    sid       = "DeleteFaceCheckVersions"
    actions   = ["s3:DeleteObject", "s3:DeleteObjectVersion"]
    resources = ["${aws_s3_bucket.uploads.arn}/face_check/*"]
  }

  # Instagram publishing stores prepared copies under instagram/<tenant>/<job>/ (older copies under
  # properties/<tenant>/instagram/<job>/) and erases every version of them on reposts and on Meta
  # data deletion requests. Property photos stay non-deletable.
  statement {
    sid       = "ListInstagramMediaVersions"
    actions   = ["s3:ListBucketVersions"]
    resources = [aws_s3_bucket.uploads.arn]
    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values   = ["instagram/*", "properties/*/instagram/*"]
    }
  }

  statement {
    sid     = "DeleteInstagramMediaVersions"
    actions = ["s3:DeleteObject", "s3:DeleteObjectVersion"]
    resources = [
      "${aws_s3_bucket.uploads.arn}/instagram/*",
      "${aws_s3_bucket.uploads.arn}/properties/*/instagram/*",
    ]
  }
}

resource "aws_iam_user_policy" "app_storage" {
  name   = "${var.project_name}-${var.environment}-app-storage-policy"
  user   = aws_iam_user.app_storage.name
  policy = data.aws_iam_policy_document.app_storage.json
}
