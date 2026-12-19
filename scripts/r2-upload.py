#!/usr/bin/env python3
"""Put one file into an R2 bucket over the S3 API.

    R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... \
        scripts/r2-upload.py cloudhub-backups dumps/x.dump /tmp/x.dump
"""
import os
import sys

import boto3
from botocore.config import Config

bucket, key, path = sys.argv[1:4]
account = os.environ["R2_ACCOUNT_ID"]
client = boto3.client(
    "s3",
    endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
    aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
    aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
    config=Config(signature_version="s3v4"),
    region_name="auto",
)
size = os.path.getsize(path)
client.upload_file(path, bucket, key)
head = client.head_object(Bucket=bucket, Key=key)
print(f"uploaded {key} {head['ContentLength']} bytes (local {size})")
